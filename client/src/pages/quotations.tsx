import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation } from "wouter";
import { useMutation, useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { FileText, Loader2, Printer, Search, Trash2, Eye, Plus, Send, Pencil, ExternalLink } from "lucide-react";
import { Layout } from "@/components/layout/layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ConfirmActionDialog } from "@/components/confirm-action-dialog";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Invoice, Quotation } from "@shared/schema";
import { PrintableInvoice } from "@/pages/invoice";

function documentToInvoice(quotation: Quotation, document: Quotation["documents"][number]): Invoice {
  return {
    invoiceNo: quotation.quotationNo,
    jobCardId: "",
    business: document.business,
    customerName: quotation.customerName,
    phoneNumber: quotation.phoneNumber,
    emailAddress: quotation.emailAddress || "",
    customerGstNumber: quotation.customerGstNumber || "",
    vehicleInfo: `${quotation.vehicleYear || ""} ${quotation.vehicleMake || ""} ${quotation.vehicleModel || ""}`.trim(),
    vehicleMake: quotation.vehicleMake || "",
    vehicleModel: quotation.vehicleModel || "",
    vehicleYear: quotation.vehicleYear || "",
    licensePlate: quotation.licensePlate || "",
    vehicleType: quotation.vehicleType || "",
    items: document.items,
    subtotal: document.subtotal,
    discount: document.discount,
    laborCharge: document.laborCharge,
    gstPercentage: document.gstPercentage,
    gstMode: document.gstMode,
    gstAmount: document.gstAmount,
    totalAmount: document.totalAmount,
    date: quotation.date,
    isPaid: false,
    payments: [],
  };
}

export default function QuotationsPage() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [search, setSearch] = useState("");
  const [selectedQuotation, setSelectedQuotation] = useState<Quotation | null>(null);
  const [quotationToDelete, setQuotationToDelete] = useState<Quotation | null>(null);
  const [sendingQuotationId, setSendingQuotationId] = useState<string | null>(null);
  const { data: quotations = [], isLoading, isError } = useQuery<Quotation[]>({
    queryKey: ["/api/quotations"],
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await apiRequest("DELETE", `/api/quotations/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/quotations"] });
      setQuotationToDelete(null);
      toast({ title: "Quotation deleted", description: "The draft quotation was removed." });
    },
    onError: (error: Error) => {
      toast({ title: "Unable to delete quotation", description: error.message, variant: "destructive" });
    },
  });

  const sendWhatsAppMutation = useMutation({
    mutationFn: async (quotation: Quotation) => {
      if (!quotation.id) throw new Error("Quotation ID is missing.");
      setSendingQuotationId(quotation.id);
      const response = await fetch(`/api/quotations/${quotation.id}/send-whatsapp`, {
        method: "POST",
        credentials: "include",
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(result.message || `WhatsApp returned HTTP ${response.status}.`);
      }
      return { quotation, result };
    },
    onSuccess: ({ quotation, result }) => {
      toast({
        title: "Quotation request accepted",
        description: `Meta accepted ${result.documentsSent} quotation document(s) for ${quotation.customerName}. Delivery confirmation is not available here.`,
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Unable to send quotation",
        description: error.message || "Check the WhatsApp Business setup and approved quotation template.",
        variant: "destructive",
      });
    },
    onSettled: () => setSendingQuotationId(null),
  });

  const filteredQuotations = useMemo(() => {
    const term = search.trim().toLowerCase();
    return quotations.filter((quotation) =>
      !term || [
        quotation.quotationNo,
        quotation.customerName,
        quotation.phoneNumber,
        quotation.licensePlate,
      ].some((value) => String(value || "").toLowerCase().includes(term)),
    );
  }, [quotations, search]);

  const printSelected = () => {
    document.body.classList.add("quotation-printing");
    window.setTimeout(() => {
      window.print();
      window.setTimeout(() => document.body.classList.remove("quotation-printing"), 250);
    }, 100);
  };

  return (
    <Layout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Quotations</h1>
            <p className="text-muted-foreground">Draft and converted quotations stay here for reference.</p>
          </div>
          <Button onClick={() => setLocation("/add-job?quotation=1")} className="bg-red-600 hover:bg-red-700">
            <Plus className="mr-2 h-4 w-4" /> New Quotation
          </Button>
        </div>

        <div className="relative max-w-xl">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search quotation, customer, phone, or vehicle..."
            className="h-11 pl-10"
          />
        </div>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle>All Quotations</CardTitle>
            <Badge variant="outline">{filteredQuotations.length} found</Badge>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-red-600" /></div>
            ) : isError ? (
              <p className="py-8 text-center text-sm text-red-600">Unable to load quotations.</p>
            ) : filteredQuotations.length === 0 ? (
              <div className="py-12 text-center text-muted-foreground">
                <FileText className="mx-auto mb-3 h-8 w-8 opacity-40" />
                <p className="font-medium">{search ? "No quotations match your search." : "No quotations yet."}</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[820px] text-sm">
                  <thead>
                    <tr className="border-b text-left text-xs uppercase text-muted-foreground">
                      <th className="px-3 py-3">Quotation</th>
                      <th className="px-3 py-3">Status</th>
                      <th className="px-3 py-3">Customer</th>
                      <th className="px-3 py-3">Vehicle</th>
                      <th className="px-3 py-3">Date</th>
                      <th className="px-3 py-3 text-right">Estimate</th>
                      <th className="px-3 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredQuotations.map((quotation) => (
                      <tr key={quotation.id} className="border-b last:border-0 hover:bg-slate-50">
                        <td className="px-3 py-3">
                          <button
                            type="button"
                            className="font-semibold text-left hover:text-red-700 hover:underline"
                            title="View quotation"
                            onClick={() => setSelectedQuotation(quotation)}
                          >
                            {quotation.quotationNo}
                          </button>
                        </td>
                        <td className="px-3 py-3">
                          <Badge className={quotation.status === "converted"
                            ? "bg-green-100 text-green-800 hover:bg-green-100"
                            : "bg-amber-100 text-amber-800 hover:bg-amber-100"}
                          >
                            {quotation.status === "converted" ? "Converted" : "Draft"}
                          </Badge>
                        </td>
                        <td className="px-3 py-3">
                          <div className="font-medium">{quotation.customerName}</div>
                          <div className="text-xs text-muted-foreground">{quotation.phoneNumber}</div>
                        </td>
                        <td className="px-3 py-3">
                          <div>{[quotation.vehicleMake, quotation.vehicleModel].filter(Boolean).join(" ") || "—"}</div>
                          <div className="text-xs text-muted-foreground">{quotation.licensePlate || "—"}</div>
                        </td>
                        <td className="px-3 py-3">{quotation.date ? format(new Date(quotation.date), "dd MMM yyyy") : "—"}</td>
                        <td className="px-3 py-3 text-right font-semibold">
                          ₹{quotation.documents.reduce((sum, document) => sum + Number(document.totalAmount || 0), 0).toLocaleString("en-IN")}
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex justify-end gap-1">
                            <Button variant="ghost" size="icon" title="View quotation" onClick={() => setSelectedQuotation(quotation)}>
                              <Eye className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              title={quotation.status === "converted"
                                ? "Already converted; view the quotation or open its job card"
                                : quotation.sourceData
                                  ? "Edit quotation or create job card"
                                  : "Rebuild this older quotation as an editable job form"}
                              disabled={quotation.status === "converted"}
                              onClick={() => setLocation(`/add-job?quotation=1&quotationId=${encodeURIComponent(quotation.id || "")}`)}
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                            {quotation.convertedJobCardId && (
                              <Button
                                variant="ghost"
                                size="icon"
                                title="Open converted job card"
                                onClick={() => setLocation(`/job-cards/${quotation.convertedJobCardId}`)}
                              >
                                <ExternalLink className="h-4 w-4 text-blue-600" />
                              </Button>
                            )}
                            <Button
                              variant="ghost"
                              size="icon"
                              className="text-green-600 hover:text-green-700 hover:bg-green-50"
                              title="Send quotation via WhatsApp"
                              disabled={Boolean(sendingQuotationId) || quotation.status === "converted"}
                              data-testid={`button-send-quotation-whatsapp-${quotation.id}`}
                              onClick={() => sendWhatsAppMutation.mutate(quotation)}
                            >
                              {sendingQuotationId === quotation.id
                                ? <Loader2 className="h-4 w-4 animate-spin" />
                                : <Send className="h-4 w-4" />}
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              title="Delete quotation"
                              onClick={() => setQuotationToDelete(quotation)}
                              disabled={deleteMutation.isPending}
                            >
                              <Trash2 className="h-4 w-4 text-red-600" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Dialog open={!!selectedQuotation} onOpenChange={(open) => !open && setSelectedQuotation(null)}>
        <DialogContent className="max-h-[92vh] max-w-5xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{selectedQuotation ? `Quotation · ${selectedQuotation.quotationNo}` : "Quotation"}</DialogTitle>
          </DialogHeader>
          {selectedQuotation && (
            <div className="space-y-4">
              <div className="flex justify-end">
                <Button onClick={printSelected} variant="outline">
                  <Printer className="mr-2 h-4 w-4" /> Print Quotation
                </Button>
              </div>
              {selectedQuotation.documents.map((document, index) => (
                <div key={`${document.business}-${index}`} className="overflow-x-auto rounded-lg border bg-white">
                  <PrintableInvoice
                    invoice={documentToInvoice(selectedQuotation, document)}
                    documentType="quotation"
                    elementId={`quotation-preview-${index}`}
                  />
                </div>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <ConfirmActionDialog
        open={!!quotationToDelete}
        onOpenChange={(open) => !open && setQuotationToDelete(null)}
        title="Delete quotation draft?"
        description="This only deletes the quotation. It does not affect job cards, invoices, or stock."
        confirmLabel="Delete Draft"
        onConfirm={() => quotationToDelete?.id && deleteMutation.mutate(quotationToDelete.id)}
        isPending={deleteMutation.isPending}
      />

      {selectedQuotation && typeof document !== "undefined" &&
        createPortal(
          <div id="quotation-print-root" aria-hidden="true">
            {selectedQuotation.documents.map((document, index) => (
              <div className="quotation-print-document" key={`${document.business}-print-${index}`}>
                <PrintableInvoice
                  invoice={documentToInvoice(selectedQuotation, document)}
                  documentType="quotation"
                  elementId={`quotation-printable-${index}`}
                />
              </div>
            ))}
          </div>,
          document.body,
        )}
      <style>{`
        #quotation-print-root { display: none; }
        @media print {
          @page { size: A4 portrait; margin: 0; }
          body.quotation-printing > *:not(#quotation-print-root) { display: none !important; }
          body.quotation-printing #quotation-print-root {
            display: block !important;
            visibility: visible !important;
            position: relative !important;
            width: 210mm !important;
            margin: 0 !important;
            padding: 0 !important;
          }
          body.quotation-printing #quotation-print-root,
          body.quotation-printing #quotation-print-root * { visibility: visible !important; }
          body.quotation-printing .quotation-print-document { page-break-after: always; }
          body.quotation-printing .print-invoice { width: 210mm !important; min-height: 297mm !important; box-sizing: border-box !important; }
        }
      `}</style>
    </Layout>
  );
}
