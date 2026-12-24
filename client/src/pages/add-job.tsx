import { Layout } from "@/components/layout/layout";
import ExpensesPage from "@/pages/expenses";
import { PAYMENT_METHODS } from "@shared/payment-methods";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { VehicleNamePicker } from "@/components/ui/vehicle-name-picker";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useForm, useFieldArray, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { calculateGstAmounts, formatGstAmount, splitGstAmount } from "@shared/gst";
import { useLocation, useSearch } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { ServiceMaster, PPFMaster, AccessoryMaster, JobCard, Inquiry, InsertInquiry, Ticket, Invoice, Quotation, ResellOrder, isAccessoryOnlyJobCard, paintingDentingJobItemSchema, paintingDentingPanels } from "@shared/schema";
import { api } from "@shared/routes";
import { useState, useEffect, useRef, useMemo } from "react";
import { createPortal } from "react-dom";
import { 
  ChevronLeft, 
  ChevronDown,
  ChevronRight,
  Loader2,
  Printer,
  Send,
  User, 
  Car, 
  Settings, 
  Shield, 
  Package, 
  FileText, 
  Ticket as TicketIcon,
  Trash2,
  Gift,
  CalendarDays,
  ShieldCheck,
} from "lucide-react";
import { HsnCombobox } from "@/components/ui/hsn-combobox";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { TicketPagination } from "@/components/tickets/ticket-pagination";
import { filterTickets, paginateTickets, TICKETS_PER_PAGE, type TicketStatusFilter } from "@shared/ticket-list";
import { filterInquiries, paginateInquiries } from "@shared/inquiry-list";
import { InquiryDateRangeFilter } from "@/components/ui/inquiry-date-range-filter";
import { PrintableInvoice } from "@/pages/invoice";
import { isFreePpfWearAndTearService } from "@shared/ppf-wear-and-tear";
import { sunfilmSectionsConflict, sunfilmSectionsTotal } from "@shared/sunfilm-pricing";
import { calculatePpfCharge } from "@shared/ppf-pricing";
import { buildQuotationDocuments, reconstructLegacyQuotationSourceData } from "@shared/quotation";
import { getVehicleMakeOptions, getVehicleModelOptions } from "@/lib/vehicle-catalog";
import { SelfKioskAppointments, SelfKioskWarranty } from "@/components/self-kiosk-tools";
import { CreateResellForm } from "@/pages/resell";
import { buildResellBuyerProfiles } from "@/lib/resell-utils";

function getPpfRollId(roll: any): string {
  const rawId = roll?._id ?? roll?.id ?? roll?.rollId;
  if (rawId == null) return "";
  if (typeof rawId === "object" && rawId.$oid) return String(rawId.$oid);
  return String(rawId);
}

function isSunfilmCategory(category: unknown): boolean {
  return String(category || "").trim().toLowerCase().replace(/[\s_-]+/g, "") === "sunfilm";
}

function RollCombobox({
  rolls,
  value,
  onChange,
  disabled,
}: {
  rolls: { id: string; name: string; availableStock: number }[];
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  const filtered = rolls.filter(r =>
    !search || r.name.toLowerCase().includes(search.toLowerCase())
  );

  const selectedRoll = rolls.find(r => r.id === value);

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        disabled={disabled}
        onClick={() => { if (!disabled) setOpen(prev => !prev); }}
        className="flex h-11 w-full items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <span className={selectedRoll ? "text-foreground" : "text-muted-foreground"}>
          {selectedRoll ? `${selectedRoll.name} (${selectedRoll.availableStock} sqft)` : "Select Roll"}
        </span>
        <ChevronDown className="h-4 w-4 opacity-50 shrink-0" />
      </button>

      {open && (
        <div className="absolute left-0 top-full mt-1 z-[9999] bg-white border border-border rounded-lg shadow-2xl w-full min-w-[220px]">
          <div className="p-2 border-b border-border/40">
            <Input
              autoFocus
              className="h-8 text-sm"
              placeholder="Search rolls..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
          <div className="overflow-y-auto" style={{ maxHeight: "288px" }}>
            {filtered.length === 0 ? (
              <div className="px-3 py-4 text-sm text-muted-foreground text-center">No rolls found</div>
            ) : (
              filtered.map(roll => (
                <button
                  key={roll.id}
                  type="button"
                  className={`w-full text-left px-3 py-2.5 text-sm hover:bg-muted/60 transition-colors border-b border-border/20 last:border-0 ${value === roll.id ? "bg-red-50 text-red-700 font-medium" : ""}`}
                  onMouseDown={e => { e.preventDefault(); onChange(roll.id); setOpen(false); setSearch(""); }}
                >
                  <span className="font-medium">{roll.name}</span>
                  <span className="text-muted-foreground ml-1.5 text-xs">({roll.availableStock} sqft)</span>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

  const jobCardSchema = z.object({
    customerName: z.string().min(1, "Customer name is required").transform(val => 
      val.split(' ').map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()).join(' ')
    ),
    phoneNumber: z.string().length(10, "Phone number must be exactly 10 digits").regex(/^\d+$/, "Phone number must contain only digits"),
    emailAddress: z.string().email("Invalid email address").optional().or(z.literal("")),
    referralSource: z.string().optional().or(z.literal("")),
    referrerName: z.string().optional().or(z.literal("")),
    referrerPhone: z.string().optional().or(z.literal("")),
    make: z.string(),
    model: z.string(),
    year: z.string().optional().or(z.literal("")).refine(val => !val || /^\d{4}$/.test(val), "Year must be a 4-digit number"),
    licensePlate: z.string().refine(val => {
      if (!val.trim()) return true;
      const standard = /^[A-Z]{2}\s\d{2}\s[A-Z]{2}\s\d{4}$/;
      const bharat = /^\d{2}\sBH\s\d{4}\s[A-Z]{2}$/;
      return standard.test(val) || bharat.test(val);
    }, "Format: AA 00 AA 0000 or YY BH 0000 AA"),
    vehicleType: z.string(),
    services: z.array(z.any()).default([]),
    ppfs: z.array(z.any()).default([]),
    accessories: z.array(z.any()).default([]),
    paintingDenting: z.array(paintingDentingJobItemSchema).default([]),
    complimentaryItems: z.array(z.object({
      id: z.string(),
      name: z.string(),
      business: z.enum(["Auto Gamma", "AGNX"]).optional(),
    })).default([]),
    laborCharge: z.coerce.number().default(0),
    discount: z.coerce.number().default(0),
    gst: z.coerce.number().default(0),
    gstMode: z.enum(["exclusive", "inclusive"]).default("exclusive"),
    serviceNotes: z.string().optional().or(z.literal("")),
    status: z.string().optional(),
    date: z.string().min(1, "Job date is required"),
    estimatedCost: z.number().optional(),
    technician: z.string().optional(),
  }).superRefine((jobCard, ctx) => {
    if (isAccessoryOnlyJobCard(jobCard)) return;

    for (const [field, label] of [
      ["make", "Vehicle make"],
      ["model", "Vehicle model"],
      ["licensePlate", "License plate"],
      ["vehicleType", "Vehicle type"],
    ] as const) {
      if (!jobCard[field].trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [field],
          message: `${label} is required`,
        });
      }
    }
  });

  type JobCardFormValues = z.infer<typeof jobCardSchema>;

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import logoImage from "@/assets/autogamma-logo.png";

function SelfKioskHome({
  onOpenInquiry,
  onOpenInvoices,
  onOpenExpenses,
  onOpenAppointments,
  onOpenWarranty,
  onOpenTicket,
  onStartCheckIn,
}: {
  onOpenInquiry: () => void;
  onOpenInvoices: () => void;
  onOpenExpenses: () => void;
  onOpenAppointments: () => void;
  onOpenWarranty: () => void;
  onOpenTicket: () => void;
  onStartCheckIn: () => void;
}) {
  return (
      <div className="kiosk-screen min-h-[100dvh] overflow-x-hidden bg-[#f7f8fa] px-4 py-3 text-slate-900 sm:px-6 sm:py-5 lg:px-8 lg:py-6">
      <div className="pointer-events-none absolute -left-32 -top-32 h-72 w-72 rounded-full bg-red-100/60 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-40 -right-32 h-96 w-96 rounded-full bg-slate-200/70 blur-3xl" />

      <div className="relative mx-auto flex min-h-[calc(100vh-2rem)] w-full max-w-5xl flex-col">
        <header className="flex items-center justify-center border-b border-slate-200/80 pb-2 sm:pb-4 md:pb-2 lg:pb-5">
          <img src={logoImage} alt="Auto Gamma" className="h-10 w-auto object-contain sm:h-12 lg:h-14" />
        </header>

        <main className="flex flex-1 flex-col justify-start pb-3 pt-0 sm:py-5 lg:justify-center lg:py-6">
          <div className="mx-auto w-full max-w-3xl text-center">
            <h1 className="mt-0 text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl lg:mt-3 lg:text-5xl">
              How can we help today?
            </h1>
            <p className="mx-auto mt-2 max-w-xl text-base leading-6 text-slate-500 sm:mt-3 sm:text-lg">
              Choose the option that best matches what you would like to do.
            </p>
          </div>

          <div className="kiosk-home-grid mx-auto mt-4 grid w-full max-w-5xl grid-cols-1 gap-3 sm:mt-7 sm:gap-4 lg:mt-8 lg:grid-cols-2 lg:gap-5">
            <button
              type="button"
              onClick={onOpenInquiry}
              className="group rounded-3xl border border-slate-200 bg-white p-3 text-left shadow-[0_12px_35px_rgba(15,23,42,0.06)] transition duration-200 hover:-translate-y-1 hover:border-red-300 hover:shadow-[0_18px_42px_rgba(15,23,42,0.1)] focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-2 sm:p-5 lg:p-6"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-red-50 text-red-600 sm:h-14 sm:w-14">
                  <FileText className="h-5 w-5 sm:h-7 sm:w-7" strokeWidth={1.8} />
                </div>
              </div>
              <div className="mt-2 sm:mt-5 lg:mt-6">
                <h2 className="text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">Send an inquiry</h2>
                <p className="mt-1 max-w-xl text-base leading-5 text-slate-500 sm:mt-3 sm:leading-6">
                  Share your name, phone number, and questions. Our team will contact you shortly.
                </p>
              </div>
              <div className="mt-2 flex items-center gap-2 text-base font-semibold text-red-600 sm:mt-5">
                Start inquiry
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
              </div>
            </button>

            <button
              type="button"
              onClick={onOpenTicket}
              className="group rounded-3xl border border-slate-200 bg-white p-3 text-left text-slate-900 shadow-[0_12px_35px_rgba(15,23,42,0.06)] transition duration-200 hover:-translate-y-1 hover:border-red-300 hover:shadow-[0_18px_42px_rgba(15,23,42,0.1)] focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-2 sm:p-5 lg:p-6"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-red-50 text-red-600 sm:h-14 sm:w-14">
                  <TicketIcon className="h-5 w-5 sm:h-7 sm:w-7" strokeWidth={1.8} />
                </div>
              </div>
              <div className="mt-2 sm:mt-5 lg:mt-6">
                <h2 className="text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">Raise a ticket</h2>
                <p className="mt-1 max-w-xl text-base leading-5 text-slate-500 sm:mt-3 sm:leading-6">
                  Report a customer issue and our team will track it for you.
                </p>
              </div>
              <div className="mt-2 flex items-center gap-2 text-base font-semibold text-red-600 sm:mt-5">
                Raise ticket
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
              </div>
            </button>

            <button
              type="button"
              onClick={onOpenInvoices}
              className="group rounded-3xl border border-slate-200 bg-white p-3 text-left text-slate-900 shadow-[0_12px_35px_rgba(15,23,42,0.06)] transition duration-200 hover:-translate-y-1 hover:border-red-300 hover:shadow-[0_18px_42px_rgba(15,23,42,0.1)] focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-2 sm:p-5 lg:p-6"
              data-testid="card-self-kiosk-invoices"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-red-50 text-red-600 sm:h-14 sm:w-14">
                  <FileText className="h-5 w-5 sm:h-7 sm:w-7" strokeWidth={1.8} />
                </div>
              </div>
              <div className="mt-2 sm:mt-5 lg:mt-6">
                <h2 className="text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">Invoices</h2>
                <p className="mt-1 max-w-xl text-base leading-5 text-slate-500 sm:mt-3 sm:leading-6">
                  Search and view customer invoices.
                </p>
              </div>
              <div className="mt-2 flex items-center gap-2 text-base font-semibold text-red-600 sm:mt-5">
                Browse invoices
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
              </div>
            </button>

            <button
              type="button"
              onClick={onStartCheckIn}
              className="group order-first rounded-3xl bg-[#e52429] p-3 text-left text-white shadow-[0_16px_40px_rgba(229,36,41,0.24)] transition duration-200 hover:-translate-y-1 hover:bg-[#cf1e23] hover:shadow-[0_20px_48px_rgba(229,36,41,0.3)] focus:outline-none focus:ring-2 focus:ring-red-600 focus:ring-offset-2 sm:p-5 lg:p-6"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white/15 text-white sm:h-14 sm:w-14">
                  <CheckCircle2 className="h-5 w-5 sm:h-7 sm:w-7" strokeWidth={1.8} />
                </div>
              </div>
              <div className="mt-2 sm:mt-5 lg:mt-6">
                <h2 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">Start your check-in</h2>
                <p className="mt-1 max-w-xl text-base leading-5 text-red-50 sm:mt-3 sm:leading-6">
                  Enter your customer and vehicle details to begin your service visit.
                </p>
              </div>
              <div className="mt-2 flex items-center gap-2 text-base font-semibold text-white sm:mt-5">
                Begin check-in
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
              </div>
            </button>
            <button
              type="button"
              onClick={onOpenExpenses}
              className="group rounded-3xl border border-slate-200 bg-white p-3 text-left shadow-[0_12px_35px_rgba(15,23,42,0.06)] transition duration-200 hover:-translate-y-1 hover:border-red-300 focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-2 sm:p-5 lg:p-6"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-red-50 text-red-600 sm:h-14 sm:w-14">
                <FileText className="h-5 w-5 sm:h-7 sm:w-7" strokeWidth={1.8} />
              </div>
              <div className="mt-2 sm:mt-5 lg:mt-6">
                <h2 className="text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">Expenses</h2>
                <p className="mt-1 text-base leading-5 text-slate-500 sm:mt-3 sm:leading-6">View and manage business expenses.</p>
              </div>
              <div className="mt-2 flex items-center gap-2 text-base font-semibold text-red-600 sm:mt-5">
                Open expenses <ArrowRight className="h-4 w-4" />
              </div>
            </button>

            <button
              type="button"
              onClick={onOpenAppointments}
              className="group rounded-3xl border border-slate-200 bg-white p-3 text-left shadow-[0_12px_35px_rgba(15,23,42,0.06)] transition duration-200 hover:-translate-y-1 hover:border-red-300 focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-2 sm:p-5 lg:p-6"
              data-testid="card-self-kiosk-appointments"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-red-50 text-red-600 sm:h-14 sm:w-14">
                <CalendarDays className="h-5 w-5 sm:h-7 sm:w-7" strokeWidth={1.8} />
              </div>
              <div className="mt-2 sm:mt-5 lg:mt-6">
                <h2 className="text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">Appointments</h2>
                <p className="mt-1 text-base leading-5 text-slate-500 sm:mt-3 sm:leading-6">Book a visit, find a booking, and update its status.</p>
              </div>
              <div className="mt-2 flex items-center gap-2 text-base font-semibold text-red-600 sm:mt-5">
                Open appointments <ArrowRight className="h-4 w-4" />
              </div>
            </button>

            <button
              type="button"
              onClick={onOpenWarranty}
              className="group rounded-3xl border border-slate-200 bg-white p-3 text-left shadow-[0_12px_35px_rgba(15,23,42,0.06)] transition duration-200 hover:-translate-y-1 hover:border-red-300 focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-2 sm:p-5 lg:p-6"
              data-testid="card-self-kiosk-warranty"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-red-50 text-red-600 sm:h-14 sm:w-14">
                <ShieldCheck className="h-5 w-5 sm:h-7 sm:w-7" strokeWidth={1.8} />
              </div>
              <div className="mt-2 sm:mt-5 lg:mt-6">
                <h2 className="text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">Warranty &amp; check-ups</h2>
                <p className="mt-1 text-base leading-5 text-slate-500 sm:mt-3 sm:leading-6">Find warranty details and record completed check-ups.</p>
              </div>
              <div className="mt-2 flex items-center gap-2 text-base font-semibold text-red-600 sm:mt-5">
                Check warranty <ArrowRight className="h-4 w-4" />
              </div>
            </button>
          </div>

        </main>
      </div>
    </div>
  );
}

function SelfKioskInquiry({ onBack }: { onBack: () => void }) {
  const { toast } = useToast();
  const [customerName, setCustomerName] = useState("");
  const [phone, setPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [inquiryPage, setInquiryPage] = useState(1);
  const [inquiryStatusFilter, setInquiryStatusFilter] = useState<"FOLLOW_UP" | "CONVERTED">("FOLLOW_UP");
  const inquiryListRef = useRef<HTMLDivElement>(null);

  const { data: inquiries = [], isLoading } = useQuery<Inquiry[]>({
    queryKey: ["/api/inquiries"],
  });

  const getWorkflowStatus = (inquiry: Inquiry): "FOLLOW_UP" | "CONVERTED" =>
    inquiry.status === "CONVERTED" || inquiry.isConverted ? "CONVERTED" : "FOLLOW_UP";

  const createInquiryMutation = useMutation({
    mutationFn: async (payload: InsertInquiry) => {
      const response = await apiRequest("POST", "/api/inquiries", payload);
      return response.json();
    },
    onSuccess: (savedInquiry: Inquiry & {
      whatsapp?: { status: "sent" | "skipped" | "failed"; reason?: string };
    }) => {
      queryClient.invalidateQueries({ queryKey: ["/api/inquiries"] });
      setCustomerName("");
      setPhone("");
      setNotes("");
      setInquiryPage(1);
      setInquiryStatusFilter("FOLLOW_UP");
      toast({
        title: savedInquiry.whatsapp?.status === "sent"
          ? "Inquiry saved and WhatsApp sent"
          : "Inquiry saved",
        description: savedInquiry.whatsapp?.status === "sent"
          ? "The approved inquiry template was sent to the customer."
          : savedInquiry.whatsapp?.reason || "Your details have been shared with our team.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Unable to save inquiry",
        description: error.message || "Please try again.",
        variant: "destructive",
      });
    },
  });

  const updateInquiryStatusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: "FOLLOW_UP" | "CONVERTED" }) => {
      const response = await apiRequest("PATCH", `/api/inquiries/${id}`, {
        status,
        isConverted: status === "CONVERTED",
      });
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/inquiries"] });
      toast({ title: "Inquiry status updated" });
    },
    onError: (error: Error) => {
      toast({
        title: "Unable to update inquiry status",
        description: error.message || "Please try again.",
        variant: "destructive",
      });
    },
  });

  const filteredInquiries = filterInquiries(inquiries, {
    search: searchTerm, status: inquiryStatusFilter, from: fromDate, to: toDate,
  });
  const inquiryPagination = paginateInquiries(filteredInquiries, inquiryPage);
  useEffect(() => {
    setInquiryPage(previous => Math.min(previous, inquiryPagination.totalPages));
  }, [inquiryPagination.totalPages]);
  useEffect(() => {
    inquiryListRef.current?.scrollTo({ top: 0 });
  }, [inquiryPagination.page, searchTerm, fromDate, toDate, inquiryStatusFilter]);

  const handleSave = () => {
    const normalizedPhone = phone.replace(/\D/g, "");
    if (!customerName.trim()) {
      toast({ title: "Name required", description: "Please enter the customer name.", variant: "destructive" });
      return;
    }
    if (!/^\d{10}$/.test(normalizedPhone)) {
      toast({ title: "Valid phone number required", description: "Enter exactly 10 digits.", variant: "destructive" });
      return;
    }

    createInquiryMutation.mutate({
      customerName: customerName.trim(),
      phone: normalizedPhone,
      email: "",
      services: [],
      accessories: [],
      notes: notes.trim(),
      ourPrice: 0,
      customerPrice: 0,
      priority: "MEDIUM",
      isConverted: false,
    });
  };

  return (
    <div className="kiosk-screen min-h-[100dvh] overflow-y-auto bg-slate-50 px-3 py-4 sm:px-5 sm:py-5 lg:px-8">
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-4 sm:gap-6">
        <div className="flex items-start gap-3 sm:gap-4">
          <Button type="button" variant="outline" size="icon" onClick={onBack} className="mt-0 shrink-0">
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <div className="min-w-0">
            <h1 className="text-xl font-black leading-tight text-slate-900 sm:text-2xl">Inquiry</h1>
            <p className="mt-1 text-xs leading-4 text-slate-500 sm:text-sm sm:leading-5">
              Leave your contact details and our team will get back to you.
            </p>
          </div>
        </div>

        <Card className="shrink-0">
          <CardHeader className="px-4 py-3 sm:px-6 sm:py-4">
            <CardTitle className="text-lg sm:text-xl">Save Your Details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 p-4 sm:p-6">
            <div className="space-y-2">
              <label className="text-sm font-semibold text-slate-700">Customer Name</label>
              <Input value={customerName} onChange={(event) => setCustomerName(event.target.value)} placeholder="Enter your name" />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-semibold text-slate-700">Phone Number</label>
              <Input
                value={phone}
                onChange={(event) => setPhone(event.target.value.replace(/\D/g, "").slice(0, 10))}
                inputMode="numeric"
                placeholder="10-digit mobile number"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-semibold text-slate-700">Notes</label>
              <Textarea value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="What would you like help with?" rows={4} />
            </div>
            <Button
              type="button"
              onClick={handleSave}
              disabled={createInquiryMutation.isPending}
              className="h-12 w-full bg-red-600 font-bold hover:bg-red-700"
            >
              {createInquiryMutation.isPending ? "Saving..." : "Save Inquiry"}
            </Button>
          </CardContent>
        </Card>

        <Card className="flex min-h-[18rem] min-w-0 flex-col overflow-hidden">
          <CardHeader className="px-4 py-3 sm:px-6 sm:py-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <CardTitle className="text-lg sm:text-xl">Saved Inquiries</CardTitle>
              <Tabs value={inquiryStatusFilter} onValueChange={value => {
                setInquiryStatusFilter(value as "FOLLOW_UP" | "CONVERTED");
                setInquiryPage(1);
              }}>
                <TabsList aria-label="Saved inquiry status">
                  <TabsTrigger value="FOLLOW_UP" data-testid="tab-kiosk-inquiries-follow-up">Follow-up</TabsTrigger>
                  <TabsTrigger value="CONVERTED" data-testid="tab-kiosk-inquiries-converted">Converted</TabsTrigger>
                </TabsList>
              </Tabs>
            </div>
          </CardHeader>
          <CardContent className="flex min-w-0 flex-col gap-4 overflow-hidden p-4 sm:p-6">
            <div className="grid min-w-0 gap-3 sm:grid-cols-2">
              <div className="min-w-0">
                <div className="h-5" aria-hidden="true" />
                <Input
                  value={searchTerm}
                  onChange={(event) => { setSearchTerm(event.target.value); setInquiryPage(1); }}
                  placeholder="Search name, phone, notes"
                  aria-label="Search name, phone, notes"
                />
              </div>
              <div className="min-w-0">
                <label className="block h-5 text-xs font-semibold leading-5 text-slate-500">Date range</label>
                <InquiryDateRangeFilter from={fromDate} to={toDate} onChange={(from, to) => {
                  setFromDate(from); setToDate(to); setInquiryPage(1);
                }} />
              </div>
            </div>

            <div ref={inquiryListRef} className="max-h-[45vh] overflow-y-auto pr-1">
              {isLoading ? (
                <p className="py-6 text-center text-sm text-slate-500">Loading inquiries...</p>
              ) : filteredInquiries.length === 0 ? (
                <p className="py-6 text-center text-sm text-slate-500">No inquiries found.</p>
              ) : (
                <div className="space-y-3">
                  {inquiryPagination.inquiries.map((inquiry) => (
                    <div key={inquiry.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3 sm:p-4">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="font-bold text-slate-900">{inquiry.customerName}</p>
                          <p className="text-sm text-slate-600">{inquiry.phone}</p>
                        </div>
                        <p className="text-xs font-semibold text-slate-500 sm:text-right">
                          {inquiry.createdAt ? new Date(inquiry.createdAt).toLocaleString("en-IN") : "Date unavailable"}
                        </p>
                      </div>
                      <p className="mt-3 text-sm text-slate-600">{inquiry.notes || "No notes added."}</p>
                      <div className="mt-3 flex gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className={`flex-1 text-xs font-bold ${
                            getWorkflowStatus(inquiry) === "FOLLOW_UP"
                              ? "border-amber-500 bg-amber-500 text-white hover:bg-amber-600"
                              : "border-slate-200 text-slate-600"
                          }`}
                          disabled={updateInquiryStatusMutation.isPending}
                          onClick={() => {
                            if (getWorkflowStatus(inquiry) !== "FOLLOW_UP") {
                              updateInquiryStatusMutation.mutate({ id: inquiry.id!, status: "FOLLOW_UP" });
                            }
                          }}
                        >
                          Follow-up
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className={`flex-1 text-xs font-bold ${
                            getWorkflowStatus(inquiry) === "CONVERTED"
                              ? "border-green-600 bg-green-600 text-white hover:bg-green-700"
                              : "border-slate-200 text-slate-600"
                          }`}
                          disabled={updateInquiryStatusMutation.isPending}
                          onClick={() => {
                            if (getWorkflowStatus(inquiry) !== "CONVERTED") {
                              updateInquiryStatusMutation.mutate({ id: inquiry.id!, status: "CONVERTED" });
                            }
                          }}
                        >
                          Converted
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            {!isLoading && <TicketPagination itemLabel="inquiries" page={inquiryPagination.page} total={filteredInquiries.length} onPageChange={setInquiryPage} />}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

type KioskCustomer = {
  id: string;
  name: string;
  phone: string;
};

function SelfKioskTicket({ onBack }: { onBack: () => void }) {
  const { toast } = useToast();
  const [customerName, setCustomerName] = useState("");
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState("");
  const [matchedCustomerId, setMatchedCustomerId] = useState("");
  const [ticketStatusFilter, setTicketStatusFilter] = useState<TicketStatusFilter>("IN_PROGRESS");
  const [ticketFromDate, setTicketFromDate] = useState("");
  const [ticketToDate, setTicketToDate] = useState("");
  const [ticketPage, setTicketPage] = useState(1);
  const ticketListRef = useRef<HTMLDivElement>(null);

  const { data: customers = [] } = useQuery<KioskCustomer[]>({
    queryKey: ["/api/customers"],
  });
  const { data: tickets = [], isLoading: isLoadingTickets } = useQuery<Ticket[]>({
    queryKey: ["/api/tickets"],
  });

  const getWorkflowStatus = (ticket: Ticket): "IN_PROGRESS" | "RESOLVED" =>
    ticket.status === "RESOLVED" ? "RESOLVED" : "IN_PROGRESS";

  const filteredTickets = filterTickets(tickets, {
    status: ticketStatusFilter, from: ticketFromDate, to: ticketToDate,
  });
  const ticketPagination = paginateTickets(filteredTickets, ticketPage);
  useEffect(() => {
    setTicketPage(previous => Math.min(previous, ticketPagination.totalPages));
  }, [ticketPagination.totalPages]);
  useEffect(() => {
    ticketListRef.current?.scrollTo({ top: 0 });
  }, [ticketPagination.page, ticketStatusFilter, ticketFromDate, ticketToDate]);

  const createTicketMutation = useMutation({
    mutationFn: async (payload: {
      customerId: string;
      customerName: string;
      phone: string;
      note: string;
    }) => {
      const response = await apiRequest("POST", "/api/tickets", payload);
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tickets"] });
      setCustomerName("");
      setPhone("");
      setNote("");
      setMatchedCustomerId("");
      toast({
        title: "Ticket raised",
        description: "Your issue has been shared with our team.",
      });
      setTicketPage(1);
    },
    onError: (error: Error) => {
      toast({
        title: "Unable to raise ticket",
        description: error.message || "Please try again.",
        variant: "destructive",
      });
    },
  });

  const updateTicketStatusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: "IN_PROGRESS" | "RESOLVED" }) => {
      const response = await apiRequest("PATCH", `/api/tickets/${id}`, { status });
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tickets"] });
      toast({ title: "Ticket status updated" });
    },
    onError: (error: Error) => {
      toast({
        title: "Unable to update ticket status",
        description: error.message || "Please try again.",
        variant: "destructive",
      });
    },
  });

  useEffect(() => {
    if (phone.length !== 10) {
      setMatchedCustomerId("");
      return;
    }

    const existingCustomer = customers.find((customer) => customer.phone === phone);
    if (existingCustomer) {
      setMatchedCustomerId(existingCustomer.id);
      setCustomerName(existingCustomer.name);
    } else {
      setMatchedCustomerId("");
    }
  }, [customers, phone]);

  const handleSave = () => {
    if (!customerName.trim()) {
      toast({
        title: "Name required",
        description: "Please enter the customer name.",
        variant: "destructive",
      });
      return;
    }
    if (!/^\d{10}$/.test(phone)) {
      toast({
        title: "Valid phone number required",
        description: "Enter exactly 10 digits.",
        variant: "destructive",
      });
      return;
    }
    if (!note.trim()) {
      toast({
        title: "Issue required",
        description: "Please describe the customer issue.",
        variant: "destructive",
      });
      return;
    }

    createTicketMutation.mutate({
      customerId: matchedCustomerId,
      customerName: customerName.trim(),
      phone,
      note: note.trim(),
    });
  };

  const isExistingCustomer = Boolean(matchedCustomerId);

  return (
    <div className="kiosk-screen min-h-[100dvh] overflow-y-auto bg-slate-50 px-3 py-4 sm:px-5 sm:py-5 lg:px-8">
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-4 sm:gap-6">
        <div className="flex items-start gap-3 sm:gap-4">
          <Button type="button" variant="outline" size="icon" onClick={onBack} className="mt-0 shrink-0">
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <div className="min-w-0">
            <h1 className="text-xl font-black leading-tight text-slate-900 sm:text-2xl">Raise a ticket</h1>
            <p className="mt-1 text-xs leading-4 text-slate-500 sm:text-sm sm:leading-5">
              Tell our team about an issue and we will track it for you.
            </p>
          </div>
        </div>

        <Card>
          <CardHeader className="px-4 py-3 sm:px-6 sm:py-4">
            <CardTitle className="text-lg sm:text-xl">Customer and issue details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 p-4 sm:p-6">
            <div className="space-y-2">
              <label className="text-sm font-semibold text-slate-700">Phone Number</label>
              <Input
                value={phone}
                onChange={(event) => setPhone(event.target.value.replace(/\D/g, "").slice(0, 10))}
                inputMode="numeric"
                placeholder="10-digit mobile number"
              />
              {phone.length === 10 && (
                <p className={`text-xs font-medium ${isExistingCustomer ? "text-emerald-600" : "text-slate-500"}`}>
                  {isExistingCustomer
                    ? "Existing customer found. This ticket will be linked to the customer."
                    : "New customer. Enter the name below to create this ticket."}
                </p>
              )}
            </div>
            <div className="space-y-2">
              <label className="text-sm font-semibold text-slate-700">Customer Name</label>
              <Input
                value={customerName}
                onChange={(event) => setCustomerName(event.target.value)}
                placeholder="Enter customer name"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-semibold text-slate-700">Issue</label>
              <Textarea
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder="Describe the customer issue..."
                rows={5}
              />
            </div>
            <Button
              type="button"
              onClick={handleSave}
              disabled={createTicketMutation.isPending}
              className="h-12 w-full bg-slate-900 font-bold hover:bg-slate-800"
            >
              {createTicketMutation.isPending ? "Raising ticket..." : "Raise Ticket"}
            </Button>
          </CardContent>
        </Card>

        <Card className="flex min-h-[18rem] min-w-0 flex-col overflow-hidden">
          <CardHeader className="px-4 py-3 sm:px-6 sm:py-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <CardTitle className="text-lg sm:text-xl">Saved Tickets</CardTitle>
              <Tabs value={ticketStatusFilter} onValueChange={value => {
                setTicketStatusFilter(value as TicketStatusFilter);
                setTicketPage(1);
              }}>
                <TabsList aria-label="Saved ticket status">
                  <TabsTrigger value="IN_PROGRESS" data-testid="tab-kiosk-tickets-unresolved">Unresolved</TabsTrigger>
                  <TabsTrigger value="RESOLVED" data-testid="tab-kiosk-tickets-resolved">Resolved</TabsTrigger>
                </TabsList>
              </Tabs>
            </div>
          </CardHeader>
          <CardContent className="flex min-w-0 flex-col gap-4 overflow-hidden p-4 sm:p-6">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <label htmlFor="kiosk-ticket-status" className="text-sm font-semibold">Status</label>
                <Select value={ticketStatusFilter} onValueChange={value => { setTicketStatusFilter(value as TicketStatusFilter); setTicketPage(1); }}>
                  <SelectTrigger id="kiosk-ticket-status" data-testid="filter-kiosk-ticket-status"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All statuses</SelectItem>
                    <SelectItem value="IN_PROGRESS">Unresolved</SelectItem>
                    <SelectItem value="RESOLVED">Resolved</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <label htmlFor="kiosk-ticket-from" className="text-sm font-semibold">Created from</label>
                <Input id="kiosk-ticket-from" data-testid="filter-kiosk-ticket-from" type="date"
                  value={ticketFromDate} max={ticketToDate || undefined}
                  onChange={event => { setTicketFromDate(event.target.value); setTicketPage(1); }} />
              </div>
              <div className="space-y-1">
                <label htmlFor="kiosk-ticket-to" className="text-sm font-semibold">Created to</label>
                <Input id="kiosk-ticket-to" data-testid="filter-kiosk-ticket-to" type="date"
                  value={ticketToDate} min={ticketFromDate || undefined}
                  onChange={event => { setTicketToDate(event.target.value); setTicketPage(1); }} />
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-slate-500">Dates include the full day in India time.</p>
              {(ticketStatusFilter !== "ALL" || ticketFromDate || ticketToDate) && (
                <Button type="button" size="sm" variant="outline" onClick={() => {
                  setTicketStatusFilter("ALL"); setTicketFromDate(""); setTicketToDate(""); setTicketPage(1);
                }}>Clear filters</Button>
              )}
            </div>
            <div ref={ticketListRef} className="max-h-[45vh] overflow-y-auto pr-1">
              {isLoadingTickets ? (
                <p className="py-6 text-center text-sm text-slate-500">Loading tickets...</p>
              ) : filteredTickets.length === 0 ? (
                <p className="py-6 text-center text-sm text-slate-500">No tickets match these filters.</p>
              ) : (
                <div className="space-y-3">
                  {ticketPagination.tickets.map((ticket) => (
                      <div key={ticket.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3 sm:p-4">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="font-bold text-slate-900">{ticket.customerName}</p>
                            <p className="text-sm text-slate-600">{ticket.phone || "No phone number"}</p>
                          </div>
                          <p className="text-xs font-semibold text-slate-500 sm:text-right">
                            {ticket.createdAt ? new Date(ticket.createdAt).toLocaleString("en-IN") : "Date unavailable"}
                          </p>
                        </div>
                        <p className="mt-3 text-sm text-slate-600">{ticket.note}</p>
                        <div className="mt-3 flex gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className={`flex-1 text-xs font-bold ${
                              getWorkflowStatus(ticket) === "IN_PROGRESS"
                                ? "border-amber-500 bg-amber-500 text-white hover:bg-amber-600"
                                : "border-slate-200 text-slate-600"
                            }`}
                            disabled={updateTicketStatusMutation.isPending}
                            onClick={() => {
                              if (getWorkflowStatus(ticket) !== "IN_PROGRESS") {
                                updateTicketStatusMutation.mutate({ id: ticket.id!, status: "IN_PROGRESS" });
                              }
                            }}
                          >
                            In-progress
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className={`flex-1 text-xs font-bold ${
                              getWorkflowStatus(ticket) === "RESOLVED"
                                ? "border-green-600 bg-green-600 text-white hover:bg-green-700"
                                : "border-slate-200 text-slate-600"
                            }`}
                            disabled={updateTicketStatusMutation.isPending}
                            onClick={() => {
                              if (getWorkflowStatus(ticket) !== "RESOLVED") {
                                updateTicketStatusMutation.mutate({ id: ticket.id!, status: "RESOLVED" });
                              }
                            }}
                          >
                            Resolved
                          </Button>
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </div>
            {!isLoadingTickets && <TicketPagination page={ticketPagination.page} total={filteredTickets.length} onPageChange={setTicketPage} />}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function AddJobPage() {
  const { toast } = useToast();
  const [location, setLocation] = useLocation();
  const isSelfKiosk = location === "/selfkiosk";
  const searchParams = new URLSearchParams(useSearch());
  const [isQuotationMode, setIsQuotationMode] = useState(
    searchParams.get("quotation") === "1" || Boolean(searchParams.get("quotationId")),
  );
  const [isResellMode, setIsResellMode] = useState(false);
  const [kioskScreen, setKioskScreen] = useState<"home" | "checkin" | "inquiry" | "ticket" | "expenses" | "appointments" | "warranty">(
    isSelfKiosk && searchParams.get("mode") === "checkin" ? "checkin" : "home",
  );
  const [kioskStep, setKioskStep] = useState(1);
  const [kioskProductSection, setKioskProductSection] = useState<"services" | "ppf" | "accessories">("services");
  const [isOpeningInvoicesFromHome, setIsOpeningInvoicesFromHome] = useState(false);
  const [isKioskInvoicesOpen, setIsKioskInvoicesOpen] = useState(false);
  const [kioskInvoiceSearch, setKioskInvoiceSearch] = useState("");
  const [kioskInvoicePage, setKioskInvoicePage] = useState(1);
  const [viewingKioskInvoice, setViewingKioskInvoice] = useState<Invoice | null>(null);
  const [sendingKioskInvoiceId, setSendingKioskInvoiceId] = useState<string | null>(null);

  useEffect(() => {
    if (isSelfKiosk) {
      window.scrollTo({ top: 0, left: 0, behavior: "auto" });
    }
  }, [isSelfKiosk, kioskScreen]);

  const jobId = searchParams.get("id");
  const quotationId = searchParams.get("quotationId");
  const prefillPhone = searchParams.get("phone");
  const prefillName = searchParams.get("name");
  const prefillEmail = searchParams.get("email");
  const prefillVehiclesStr = searchParams.get("vehicles");

  const { data: jobCards = [], isFetched: isJobCardsFetched } = useQuery<JobCard[]>({
    queryKey: ["/api/job-cards"],
  });
  const { data: resellOrders = [] } = useQuery<ResellOrder[]>({
    queryKey: ["/api/resell"],
    enabled: isResellMode,
  });
  const resellBuyers = useMemo(
    () => buildResellBuyerProfiles(resellOrders),
    [resellOrders],
  );
  const { data: savedQuotations = [] } = useQuery<Quotation[]>({
    queryKey: ["/api/quotations"],
    enabled: !isSelfKiosk || isQuotationMode,
  });

  const {
    data: kioskInvoices = [],
    isLoading: isLoadingKioskInvoices,
    isError: hasKioskInvoicesError,
    refetch: refetchKioskInvoices,
  } = useQuery<Invoice[]>({
    queryKey: ["/api/invoices"],
    enabled: isSelfKiosk && isKioskInvoicesOpen,
  });

  const filteredKioskInvoices = kioskInvoices.filter((invoice) => {
    const search = kioskInvoiceSearch.trim().toLowerCase();
    if (!search) return true;
    return [
      invoice.invoiceNo,
      invoice.customerName,
      invoice.phoneNumber,
      invoice.business,
    ].some((value) => String(value || "").toLowerCase().includes(search));
  });
  const pagedKioskInvoices = filteredKioskInvoices.slice(
    (kioskInvoicePage - 1) * TICKETS_PER_PAGE,
    kioskInvoicePage * TICKETS_PER_PAGE,
  );

  const handleKioskInvoicePrint = () => {
    if (!document.getElementById("invoice-print-root")) {
      toast({
        title: "Print unavailable",
        description: "The invoice content is not ready yet. Please try again.",
        variant: "destructive",
      });
      return;
    }

    const cleanupPrintMode = () => {
      document.body.classList.remove("invoice-printing");
      window.removeEventListener("afterprint", cleanupPrintMode);
    };

    document.body.classList.add("invoice-printing");
    window.addEventListener("afterprint", cleanupPrintMode);
    requestAnimationFrame(() => window.print());
  };

  const handleSendKioskInvoice = async (invoice: Invoice) => {
    if (!invoice.id || sendingKioskInvoiceId) return;

    setSendingKioskInvoiceId(invoice.id);
    try {
      const response = await apiRequest("POST", `/api/invoices/${invoice.id}/send-whatsapp`);
      const result = await response.json();
      toast({
        title: "Invoice request accepted",
        description: `Meta accepted the invoice for ${invoice.customerName} at +${result.recipient || "the saved number"}. This app does not yet receive WhatsApp delivery confirmations.`,
      });
    } catch (error: any) {
      toast({
        title: "Unable to send invoice",
        description: error?.message || "Please check the WhatsApp Business setup and try again.",
        variant: "destructive",
      });
    } finally {
      setSendingKioskInvoiceId(null);
    }
  };

  const [hasPrefilled, setHasPrefilled] = useState(false);
  const [isFetchingCustomer, setIsFetchingCustomer] = useState(false);
  const [fetchedCustomerVehicles, setFetchedCustomerVehicles] = useState<Array<{
    make: string; model: string; year: string; licensePlate: string; vehicleType: string;
  }>>([]);
  const [selectedVehicleKey, setSelectedVehicleKey] = useState<string>("");
  const [complimentarySelection, setComplimentarySelection] = useState<string[]>([]);
  const [isComplimentaryPickerOpen, setIsComplimentaryPickerOpen] = useState(false);

  const form = useForm<JobCardFormValues>({
    resolver: zodResolver(jobCardSchema),
    defaultValues: {
      customerName: "",
      phoneNumber: "",
      emailAddress: "",
      referralSource: "",
      referrerName: "",
      referrerPhone: "",
      make: "",
      model: "",
      year: "",
      licensePlate: "",
      vehicleType: "",
      services: [],
      ppfs: [],
      accessories: [],
      paintingDenting: [],
      complimentaryItems: [],
      laborCharge: 0,
      discount: 0,
      gst: 0,
      gstMode: "exclusive",
      serviceNotes: "",
      date: new Date().toISOString().split("T")[0],
    },
  });

  // Watch phone number and fetch customer data when it reaches 10 digits
  useEffect(() => {
    const phoneNumber = form.watch("phoneNumber");
    if (phoneNumber && phoneNumber.length === 10) {
      setIsFetchingCustomer(true);
      fetch(`/api/customers/by-phone/${phoneNumber}`)
        .then(res => {
          if (res.ok) return res.json();
          throw new Error("Not found");
        })
        .then(customer => {
          if (customer) {
            form.setValue("customerName", customer.customerName || "");
            form.setValue("emailAddress", customer.emailAddress || "");

            const vehicles: Array<{ make: string; model: string; year: string; licensePlate: string; vehicleType: string }> =
              customer.vehicles && customer.vehicles.length > 0
                ? customer.vehicles
                : [{ make: customer.make || "", model: customer.model || "", year: customer.year || "", licensePlate: customer.licensePlate || "", vehicleType: customer.vehicleType || "" }];

            setFetchedCustomerVehicles(vehicles);

            if (vehicles.length === 1) {
              // Only one vehicle — auto-fill as before
              const v = vehicles[0];
              form.setValue("make", v.make);
              form.setValue("model", v.model);
              form.setValue("year", v.year);
              form.setValue("licensePlate", v.licensePlate);
              form.setValue("vehicleType", v.vehicleType);
              setSelectedVehicleKey(`${v.make}-${v.model}-${v.licensePlate}`);
            } else {
              // Multiple vehicles — show selector, auto-select the most recent one
              const v = vehicles[0];
              form.setValue("make", v.make);
              form.setValue("model", v.model);
              form.setValue("year", v.year);
              form.setValue("licensePlate", v.licensePlate);
              form.setValue("vehicleType", v.vehicleType);
              setSelectedVehicleKey(`${v.make}-${v.model}-${v.licensePlate}`);
            }
          }
        })
        .catch(() => {
          // Customer not found — allow user to enter new data
          setFetchedCustomerVehicles([]);
          setSelectedVehicleKey("");
        })
        .finally(() => setIsFetchingCustomer(false));
    } else if (!phoneNumber || phoneNumber.length < 10) {
      // Phone cleared or incomplete — reset vehicle selector
      setFetchedCustomerVehicles([]);
      setSelectedVehicleKey("");
    }
  }, [form.watch("phoneNumber"), form]);

  useEffect(() => {
    if ((prefillPhone || prefillName) && !jobId && isJobCardsFetched && !hasPrefilled) {
      const existingJob = jobCards.find(j => j.phoneNumber === prefillPhone);
      let previousVehicles: any[] = [];
      
      // Parse vehicles from URL parameter
      if (prefillVehiclesStr) {
        try {
          const decoded = decodeURIComponent(prefillVehiclesStr);
          previousVehicles = JSON.parse(decoded);
          console.log("Parsed vehicles from URL:", previousVehicles);
        } catch (e) {
          console.error("Failed to parse vehicles from URL:", e, "Raw string:", prefillVehiclesStr);
        }
      }
      
      // Get the first vehicle or fallback to existing job's first vehicle
      let firstVehicle: any = null;
      if (previousVehicles && previousVehicles.length > 0) {
        firstVehicle = previousVehicles[0];
      } else if (existingJob) {
        // Fallback: try to construct from existing job
        firstVehicle = {
          make: existingJob.make,
          model: existingJob.model,
          year: existingJob.year,
          plate: existingJob.licensePlate,
          type: existingJob.vehicleType
        };
      }
      
      form.reset({
        customerName: prefillName || existingJob?.customerName || "",
        phoneNumber: prefillPhone || existingJob?.phoneNumber || "",
        emailAddress: prefillEmail || existingJob?.emailAddress || "",
        referralSource: existingJob?.referralSource || "",
        referrerName: existingJob?.referrerName || "",
        referrerPhone: existingJob?.referrerPhone || "",
        make: firstVehicle?.make || "",
        model: firstVehicle?.model || "",
        year: firstVehicle?.year || "",
        licensePlate: firstVehicle?.plate || "",
        vehicleType: firstVehicle?.type || "",
        services: [],
        ppfs: [],
        accessories: [],
        paintingDenting: [],
        complimentaryItems: [],
        laborCharge: 0,
        discount: 0,
        gst: 18,
        gstMode: "exclusive",
        serviceNotes: "",
      });
      setHasPrefilled(true);
    }
  }, [prefillPhone, prefillName, prefillEmail, prefillVehiclesStr, jobId, jobCards, isJobCardsFetched, hasPrefilled, form]);

  const { data: jobToEdit, isLoading: isLoadingJob, refetch: refetchJob } = useQuery<JobCard>({
    queryKey: ["/api/job-cards", jobId],
    queryFn: async () => {
      console.log("Fetching job for edit, jobId:", jobId);
      const res = await fetch(`/api/job-cards/${jobId}`);
      if (!res.ok) throw new Error("Failed to fetch job");
      const data = await res.json();
      console.log("Fetched job data:", data);
      return data;
    },
    enabled: !!jobId,
    staleTime: 0, 
    gcTime: 0,    
    refetchOnWindowFocus: true,
    refetchOnMount: true,
  });

  const { data: quotationToEdit, isLoading: isLoadingQuotation, isError: hasQuotationLoadError } = useQuery<Quotation>({
    queryKey: ["/api/quotations", quotationId],
    queryFn: async () => {
      const response = await fetch(`/api/quotations/${quotationId}`);
      if (!response.ok) throw new Error("Failed to load quotation");
      return response.json();
    },
    enabled: !!quotationId,
  });

  // Force refetch whenever jobId changes and also on component mount
  useEffect(() => {
    if (jobId) {
      console.log("Job ID effect triggered for", jobId, "- forcing refetch");
      refetchJob();
    }
  }, [jobId, refetchJob]);

  // Handle initial form reset and subsequent Job ID changes
  useEffect(() => {
    // If we have a jobId but the jobToEdit is either missing or belongs to a different ID, don't reset yet
    if (jobId && jobToEdit && String(jobToEdit.id) === String(jobId)) {
      const savedPpfs = jobToEdit.ppfs || [];
      const freePpfWasApplied = isFreePpfWearAndTearService(savedPpfs);
      setFreePpfWearAndTear(freePpfWasApplied);
      console.log("Resetting form with matched jobToEdit data for jobId:", jobId);
      form.reset({
        customerName: jobToEdit.customerName || "",
        phoneNumber: jobToEdit.phoneNumber || "",
        emailAddress: jobToEdit.emailAddress || "",
        referralSource: jobToEdit.referralSource || "",
        referrerName: jobToEdit.referrerName || "",
        referrerPhone: jobToEdit.referrerPhone || "",
        make: jobToEdit.make || "",
        model: jobToEdit.model || "",
        year: jobToEdit.year || "",
        licensePlate: jobToEdit.licensePlate || "",
        vehicleType: jobToEdit.vehicleType || "",
        services: (jobToEdit.services || []).map(s => ({
          serviceId: (s as any).serviceId || (s as any).id,
          id: (s as any).serviceId || (s as any).id,
          name: s.name,
          price: s.price,
          technician: s.technician,
          hsnCode: (s as any).hsnCode || ""
        })),
        ppfs: (jobToEdit.ppfs || []).reduce((acc: any[], p: any) => {
          const ppfId = String((p as any).ppfId || (p as any).id || (p as any)._id);
          const warranty = (p as any).warranty || p.name?.match(/\((.*)\)/)?.[1]?.split(" - ")?.[1] || "";
          
          console.log('Mapping PPF entry:', { ppfId, warranty, original: p });
          
          // Improved existing entry matching: explicitly handle cases where ppfId might be missing or different field names
          const existing = acc.find(item => {
            const itemPpfId = String(item.ppfId || item.id || item._id);
            return itemPpfId === ppfId && item.warranty === warranty;
          });
          
          if (existing) {
            const existingTechnicianId = String(existing.technicianId || "");
            const incomingTechnicianId = String(p.technicianId || "");
            const existingTechnicianName = String(existing.technician || "").trim().toLocaleLowerCase();
            const incomingTechnicianName = String(p.technician || "").trim().toLocaleLowerCase();
            if (
              (existingTechnicianId && incomingTechnicianId && existingTechnicianId !== incomingTechnicianId) ||
              (!existingTechnicianId && !incomingTechnicianId && existingTechnicianName && incomingTechnicianName && existingTechnicianName !== incomingTechnicianName)
            ) {
              existing.technicianId = "";
              existing.technician = "";
            } else {
              existing.technicianId ||= incomingTechnicianId;
              existing.technician ||= p.technician;
            }
            existing.wearAndTearFree = Boolean(existing.wearAndTearFree || p.wearAndTearFree || freePpfWasApplied);
            existing.standardPrice = Number(existing.standardPrice ?? p.standardPrice ?? p.price ?? 0);
            if (existing.customTotalPrice === undefined && p.customTotalPrice !== undefined) {
              existing.customTotalPrice = Number(p.customTotalPrice);
            }
            if (existing.wearAndTearFree) existing.price = 0;
            // Group rolls for same PPF and Warranty
            existing.rollUsed = (existing.rollUsed || 0) + (p.rollUsed || 0);
            
            // Rebuild the name by aggregating quantities from the name strings
            // We need to parse all quantities from the incoming name too
            const rollMatches = (p.name || "").matchAll(/Quantity: (\d+(?:\.\d+)?)sqft \(from (.*?)\)/g);
            for (const match of rollMatches) {
              const qty = match[1];
              const rollName = match[2];
              
              const existingRollRegex = new RegExp(`Quantity: (\\d+(?:\\.\\d+)?)sqft \\(from ${rollName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\)`);
              const existingRollMatch = (existing.name || "").match(existingRollRegex);
              
              if (existingRollMatch) {
                const oldQty = parseFloat(existingRollMatch[1]);
                const newQty = oldQty + parseFloat(qty);
                existing.name = existing.name.replace(existingRollRegex, `Quantity: ${newQty}sqft (from ${rollName})`);
              } else {
                existing.name += ` , Quantity: ${qty}sqft (from ${rollName})`;
              }
            }
            
            // Update rollsUsed array
            const rollsToMerge = p.rollsUsed || (p.rollId ? [{
              rollId: p.rollId,
              rollName: p.rollName || "Unknown Roll",
              rollUsed: p.rollUsed
            }] : []);

            rollsToMerge.forEach((newRoll: any) => {
              existing.rollsUsed = existing.rollsUsed || [];
              const existingRollEntry = existing.rollsUsed.find((r: any) => r.rollId === newRoll.rollId);
              if (existingRollEntry) {
                existingRollEntry.rollUsed += newRoll.rollUsed;
              } else {
                existing.rollsUsed.push({
                  rollId: newRoll.rollId,
                  rollName: newRoll.rollName || "Unknown Roll",
                  rollUsed: newRoll.rollUsed
                });
              }
            });
          } else {
            acc.push({
              ppfId,
              id: ppfId,
              name: p.name,
              price: freePpfWasApplied || (p as any).wearAndTearFree ? 0 : p.price,
              standardPrice: (p as any).standardPrice ?? p.price,
              customTotalPrice: (p as any).customTotalPrice,
              wearAndTearFree: Boolean((p as any).wearAndTearFree || freePpfWasApplied),
              technician: p.technician,
              technicianId: (p as any).technicianId || "",
              rollUsed: p.rollUsed,
              rollsUsed: p.rollsUsed || (p.rollId ? [{
                rollId: p.rollId,
                rollName: p.rollName || "Unknown Roll",
                rollUsed: p.rollUsed
              }] : []),
              warranty,
              hsnCode: p.hsnCode || ""
            });
          }
          return acc;
        }, []),
          accessories: (jobToEdit.accessories || []).map(a => {
            const accId = (a as any).accessoryId || (a as any).id || (a as any)._id;
            return {
              accessoryId: String(accId),
              id: String(accId),
              name: a.name,
              category: (a as any).category || "",
              price: a.price,
              quantity: a.quantity || 1,
              customTotalPrice: (a as any).customTotalPrice == null
                ? undefined
                : Number((a as any).customTotalPrice),
              sunfilmSections: (a as any).sunfilmSections || undefined,
              hsnCode: (a as any).hsnCode || ""
            };
          }),
        paintingDenting: jobToEdit.paintingDenting || [],
        complimentaryItems: (jobToEdit.complimentaryItems || []).map((item: any) => ({
          id: String(item.id || item._id || ""),
          name: item.name || "",
          business: item.business || "Auto Gamma",
        })),
        laborCharge: jobToEdit.laborCharge || 0,
        discount: jobToEdit.discount || 0,
        gst: jobToEdit.gst ?? 0,
        gstMode: jobToEdit.gstMode ?? "exclusive",
        serviceNotes: jobToEdit.serviceNotes || "",
        date: jobToEdit.date ? new Date(jobToEdit.date).toISOString().split("T")[0] : new Date().toISOString().split("T")[0],
      });
    } else if (!jobId && !prefillPhone) {
      setFreePpfWearAndTear(false);
      // Only clear form if there's no prefillPhone (prefillPhone is handled by its own useEffect)
      console.log("No jobId and no prefillPhone - Clearing form for new job card");
      form.reset({
        customerName: "",
        phoneNumber: "",
        emailAddress: "",
        referralSource: "",
        referrerName: "",
        referrerPhone: "",
        make: "",
        model: "",
        year: "",
        licensePlate: "",
        vehicleType: "",
        services: [],
        ppfs: [],
        accessories: [],
        paintingDenting: [],
        complimentaryItems: [],
        laborCharge: 0,
        discount: 0,
        gst: 0,
        gstMode: "exclusive",
        serviceNotes: "",
        date: new Date().toISOString().split("T")[0],
      });
    }
  }, [jobToEdit, jobId, prefillPhone, form.reset]);

  useEffect(() => {
    if (!quotationId || !quotationToEdit) return;
    const saved = (quotationToEdit.sourceData as Record<string, any> | undefined) ||
      reconstructLegacyQuotationSourceData(quotationToEdit);
    const services = Array.isArray(saved.services) ? saved.services : [];
    const ppfs = Array.isArray(saved.ppfs) ? saved.ppfs : [];
    const accessories = Array.isArray(saved.accessories) ? saved.accessories : [];
    const paintingDenting = Array.isArray(saved.paintingDenting) ? saved.paintingDenting : [];
    const complimentaryItems = Array.isArray(saved.complimentaryItems) ? saved.complimentaryItems : [];

    form.reset({
      customerName: saved.customerName || quotationToEdit.customerName || "",
      phoneNumber: saved.phoneNumber || quotationToEdit.phoneNumber || "",
      emailAddress: saved.emailAddress || quotationToEdit.emailAddress || "",
      referralSource: saved.referralSource || "",
      referrerName: saved.referrerName || "",
      referrerPhone: saved.referrerPhone || "",
      make: saved.make || quotationToEdit.vehicleMake || "",
      model: saved.model || quotationToEdit.vehicleModel || "",
      year: saved.year || quotationToEdit.vehicleYear || "",
      licensePlate: saved.licensePlate || quotationToEdit.licensePlate || "",
      vehicleType: saved.vehicleType || quotationToEdit.vehicleType || "",
      services,
      ppfs,
      accessories,
      paintingDenting,
      complimentaryItems,
      laborCharge: Number(saved.laborCharge) || 0,
      discount: Number(saved.discount) || 0,
      gst: Number(saved.gst) || 0,
      gstMode: saved.gstMode || "exclusive",
      serviceNotes: saved.serviceNotes || "",
      date: saved.date || quotationToEdit.date || new Date().toISOString().slice(0, 10),
    } as JobCardFormValues);

    const savedAssignments = saved.businessAssignments && typeof saved.businessAssignments === "object"
      ? { ...saved.businessAssignments }
      : {};
    const addAssignments = (kind: string, items: any[]) => items.forEach((item, index) => {
      savedAssignments[`${kind}-${index}`] ||= item.business || "Auto Gamma";
    });
    addAssignments("service", services);
    addAssignments("ppf", ppfs);
    addAssignments("accessory", accessories);
    addAssignments("paintingDenting", paintingDenting);
    addAssignments("complimentary", complimentaryItems);
    setBusinessAssignments(savedAssignments);
    setLaborBusiness(saved.laborBusiness || "Auto Gamma");
    setDiscountBusiness(saved.discountBusiness || "Auto Gamma");
    setDiscountType(saved.discountBusiness === "Split" ? "Split" : "Total");
    setDiscountSplit(saved.discountSplit || {
      autoGamma: Number(saved.autoGammaDiscount) || Number(saved.discount) || 0,
      agnx: Number(saved.agnxDiscount) || 0,
    });
    setHasGst(Boolean(saved.hasGst || saved.customerGstNumber || quotationToEdit.customerGstNumber));
    setGstNumber(saved.gstNumber || quotationToEdit.customerGstNumber || "");
    setFreePpfWearAndTear(Boolean(saved.freePpfWearAndTear || ppfs.some((item: any) => item.wearAndTearFree)));
    setHasPrefilled(true);
  }, [quotationId, quotationToEdit, form.reset]);

  const { fields: serviceFields, append: appendService, remove: removeService } = useFieldArray({
    control: form.control,
    name: "services",
  });

  const { fields: ppfFields, append: appendPPF, remove: removePPF } = useFieldArray({
    control: form.control,
    name: "ppfs",
  });

  const { fields: accessoryFields, append: appendAccessory, remove: removeAccessory } = useFieldArray({
    control: form.control,
    name: "accessories",
  });
  const { fields: paintingDentingFields, append: appendPaintingDenting, remove: removePaintingDenting, update: updatePaintingDenting } = useFieldArray({
    control: form.control,
    name: "paintingDenting",
  });
  const paintingDentingValues = useWatch({
    control: form.control,
    name: "paintingDenting",
  }) || [];
  const wholeCarTouchupIndex = paintingDentingValues.findIndex(
    item => item.panel.trim().toLowerCase() === "whole car" && item.workType === "Touch-up",
  );

  // Masters Queries
  const { data: services = [] } = useQuery<ServiceMaster[]>({
    queryKey: [api.masters.services.list.path],
  });
  const chargeableServices = services.filter(
    service => String(service.category || "").trim().toLowerCase() !== "complimentary",
  );
  const complimentaryServices = services.filter(
    service => String(service.category || "").trim().toLowerCase() === "complimentary" && Boolean(service.id),
  );
  const selectedComplimentaryItems = form.watch("complimentaryItems") || [];
  const accessoryOnlyJobCard = isAccessoryOnlyJobCard({
    accessories: form.watch("accessories"),
    services: form.watch("services"),
    ppfs: form.watch("ppfs"),
    paintingDenting: form.watch("paintingDenting"),
    complimentaryItems: form.watch("complimentaryItems"),
    laborCharge: form.watch("laborCharge"),
  });
  const vehicleMakeValue = form.watch("make") || "";
  const savedVehiclePairs = useMemo(() => [
    ...jobCards.map((job) => ({ make: job.make, model: job.model })),
    ...savedQuotations.map((quotation) => ({
      make: quotation.vehicleMake,
      model: quotation.vehicleModel,
    })),
  ].map((vehicle) => ({
    make: String(vehicle.make || "").trim(),
    model: String(vehicle.model || "").trim(),
  })).filter((vehicle) => vehicle.make || vehicle.model), [jobCards, savedQuotations]);
  const vehicleMakeOptions = useMemo(
    () => getVehicleMakeOptions(savedVehiclePairs),
    [savedVehiclePairs],
  );
  const vehicleModelOptions = useMemo(
    () => getVehicleModelOptions(vehicleMakeValue, savedVehiclePairs),
    [savedVehiclePairs, vehicleMakeValue],
  );
  const selectedPpfsForForm = form.watch("ppfs") || [];
  const hasUnassignedLegacyPpfRolls = selectedPpfsForForm.some(
    (ppf: any) => Boolean(ppf.legacyRollSelectionRequired),
  );
  const selectedComplimentaryIds = new Set(
    selectedComplimentaryItems.map((item) => String(item.id)),
  );
  const { data: ppfMasters = [], isLoading: isLoadingPpfMasters } = useQuery<PPFMaster[]>({
    queryKey: [api.masters.ppf.list.path],
  });

  useEffect(() => {
    if (!quotationId || isLoadingPpfMasters) return;
    const currentPpfs = form.getValues("ppfs") || [];
    if (!currentPpfs.some((ppf: any) => ppf.legacyRollSelectionRequired)) return;

    const normalizeName = (value: unknown) =>
      String(value || "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "");
    const resolvedPpfs = currentPpfs.map((ppf: any) => {
      if (!ppf.legacyRollSelectionRequired) return ppf;
      const master = ppfMasters.find((item) =>
        (ppf.ppfId && String(item.id) === String(ppf.ppfId)) ||
        normalizeName(item.name) === normalizeName(String(ppf.name || "").split("\n")[0]),
      );
      const originalRolls = Array.isArray(ppf.rollsUsed) ? ppf.rollsUsed : [];
      const rollsToResolve = originalRolls.length
        ? originalRolls
        : Number(ppf.rollUsed) > 0
          ? [{ rollId: "", rollName: "Roll needs selection", rollUsed: Number(ppf.rollUsed) }]
          : [];
      const rollsUsed = rollsToResolve.map((entry: any) => {
        if (entry.rollId) return entry;
        const matchingRoll = master?.rolls?.find(
          (roll: any) => normalizeName(roll.name) === normalizeName(entry.rollName),
        );
        return matchingRoll
          ? { ...entry, rollId: getPpfRollId(matchingRoll), rollName: matchingRoll.name }
          : entry;
      });
      const expectedSqft = Number(ppf.rollUsed) || 0;
      const assignedSqft = rollsUsed.reduce(
        (sum: number, roll: any) => sum + (Number(roll.rollUsed) || 0),
        0,
      );
      const allRollsAssigned =
        rollsUsed.length > 0 &&
        rollsUsed.every((roll: any) => Boolean(roll.rollId)) &&
        (expectedSqft <= 0 || Math.abs(assignedSqft - expectedSqft) < 0.01);
      return {
        ...ppf,
        rollsUsed,
        rollId: rollsUsed.length === 1 ? rollsUsed[0].rollId || "" : "",
        rollName: rollsUsed.length === 1 ? rollsUsed[0].rollName || "" : "",
        legacyRollSelectionRequired: !allRollsAssigned,
      };
    });
    form.setValue("ppfs", resolvedPpfs, { shouldDirty: false });
  }, [quotationId, quotationToEdit, isLoadingPpfMasters, ppfMasters, form]);
  const { data: accessories = [] } = useQuery<AccessoryMaster[]>({
    queryKey: [api.masters.accessories.list.path],
  });
  const { data: technicians = [] } = useQuery<any[]>({
    queryKey: [api.technicians.list.path],
  });

  // Local selection states
  const [selectedService, setSelectedService] = useState("");
  const [selectedPaintingPanels, setSelectedPaintingPanels] = useState<string[]>([]);
  const [customPaintingPanelName, setCustomPaintingPanelName] = useState("");
  const [selectedServiceVehicleType, setSelectedServiceVehicleType] = useState("");
  const [selectedServiceWarranty, setSelectedServiceWarranty] = useState("");
  const [selectedTechnician, setSelectedTechnician] = useState("");
  const [selectedPpfTechnician, setSelectedPpfTechnician] = useState("");
  useEffect(() => {
    setSelectedPpfTechnician("");
  }, [jobId, quotationId]);
  const [selectedPPF, setSelectedPPF] = useState("");
  const currentPPF = ppfMasters.find(p => p.id === selectedPPF);
  const [selectedPPFRoll, setSelectedPPFRoll] = useState("");
  const [selectedPPFVehicleType, setSelectedPPFVehicleType] = useState("");
  const [selectedWarranty, setSelectedWarranty] = useState("");
  const [freePpfWearAndTear, setFreePpfWearAndTear] = useState(false);
  const [rollQty, setRollQty] = useState(0);
  const [selectedAccessoryCategory, setSelectedAccessoryCategory] = useState("");
  const [accessorySearch, setAccessorySearch] = useState("");
  const [categorySearch, setCategorySearch] = useState("");
  const [newAccessoryPrice, setNewAccessoryPrice] = useState<string>("");
  const [selectedAccessory, setSelectedAccessory] = useState("");
  const [accessoryQty, setAccessoryQty] = useState(1);
  const [accessoryWindowType, setAccessoryWindowType] = useState<"4window" | "6window" | "">("");
  const [additionalSunfilmTotal, setAdditionalSunfilmTotal] = useState("");
  const [selectedSunfilmSectionIds, setSelectedSunfilmSectionIds] = useState<string[]>([]);
  const sunfilmAccessoryCount = accessoryFields.filter((field: any) => {
    const master = accessories.find((item) =>
      String(item.id) === String(field.accessoryId || field.id || field._id || ""),
    );
    return isSunfilmCategory(field.category || master?.category);
  }).length;
  const selectedAccessoryMaster = accessories.find((item) => String(item.id) === String(selectedAccessory));
  const selectedAccessoryIsSunfilm = Boolean(
    selectedAccessory && isSunfilmCategory(selectedAccessoryMaster?.category || selectedAccessoryCategory),
  );
  const selectedAccessoryHasSectionPricing = Boolean(
    selectedAccessoryIsSunfilm && selectedAccessoryMaster?.sunfilmOptions?.length,
  );
  const isAddingAdditionalSunfilm =
    selectedAccessoryIsSunfilm && !selectedAccessoryHasSectionPricing && sunfilmAccessoryCount > 0;
  useEffect(() => {
    setAdditionalSunfilmTotal("");
    setSelectedSunfilmSectionIds([]);
  }, [selectedAccessory]);
  const assignedPpfTechnicianIds = Array.from(new Set(
    selectedPpfsForForm.map((ppf: any) => {
      const assignedId = String(ppf.technicianId || "").trim();
      if (assignedId) return assignedId;
      const matchingTechnicians = technicians.filter((technician) =>
        String(technician.name || "").trim().toLocaleLowerCase() ===
        String(ppf.technician || "").trim().toLocaleLowerCase(),
      );
      return matchingTechnicians.length === 1 ? String(matchingTechnicians[0].id) : "";
    }).filter(Boolean),
  ));
  const ppfTechnicianId = selectedPpfTechnician ||
    (assignedPpfTechnicianIds.length === 1 ? assignedPpfTechnicianIds[0] : "");
  const ppfTechnician = technicians.find((technician) => String(technician.id) === ppfTechnicianId);

  const handlePpfTechnicianChange = (technicianId: string) => {
    const technician = technicians.find((item) => String(item.id) === technicianId);
    setSelectedPpfTechnician(technicianId);
    const currentPpfs = form.getValues("ppfs") || [];
    if (currentPpfs.length) {
      form.setValue(
        "ppfs",
        currentPpfs.map((ppf: any) => ({
          ...ppf,
          technicianId,
          technician: technician?.name || "",
        })),
        { shouldDirty: true },
      );
    }
  };

  const addPaintingPanels = () => {
    const existing = new Set<string>((form.getValues("paintingDenting") || []).map(item => item.panel.trim().toLowerCase()));
    const panelsToAdd = selectedPaintingPanels.filter(panel => !existing.has(panel.trim().toLowerCase()));
    panelsToAdd.forEach(panel => appendPaintingDenting({
      id: `painting-denting-${panel.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
      panel,
      workType: "Painting & Denting",
      price: 3500,
      business: "Auto Gamma",
    }));
    setSelectedPaintingPanels([]);
  };

  const setWholeCarTouchup = (enabled: boolean) => {
    const items = form.getValues("paintingDenting") || [];
    const index = items.findIndex(
      item => item.panel.trim().toLowerCase() === "whole car" && item.workType === "Touch-up",
    );
    if (enabled && index === -1) {
      appendPaintingDenting({
        id: "painting-denting-whole-car-touchup",
        panel: "Whole Car",
        workType: "Touch-up",
        price: 0,
        business: "Auto Gamma",
      });
    } else if (!enabled && index !== -1) {
      removePaintingDenting(index);
    }
  };

  const addCustomPaintingPanel = () => {
    const panel = customPaintingPanelName.trim();
    if (!panel) return;
    const duplicate = (form.getValues("paintingDenting") || []).some(item =>
      item.panel.trim().toLowerCase() === panel.toLowerCase()
    ) || selectedPaintingPanels.some(selected => selected.toLowerCase() === panel.toLowerCase())
      || paintingPanelOptions.some(existingPanel => existingPanel.trim().toLowerCase() === panel.toLowerCase());
    if (duplicate) {
      toast({ title: "Panel already exists", description: "Choose it from the panel list instead of adding a duplicate." });
      return;
    }
    appendPaintingDenting({
      id: `painting-denting-custom-${Date.now()}`,
      panel,
      workType: "Painting & Denting",
      price: 3500,
      business: "Auto Gamma",
    });
    setCustomPaintingPanelName("");
  };

  const paintingPanelOptions = Array.from(new Set([
    ...paintingDentingPanels,
    ...jobCards.flatMap(card => (card.paintingDenting || []).map(item => item.panel)),
  ]));

  const filteredCategories = Array.from(new Set(accessories.map(a => a.category))).filter(cat => 
    cat.toLowerCase().includes(categorySearch.toLowerCase())
  );

  const filteredAccessories = accessories.filter(a => 
    a.category === selectedAccessoryCategory && 
    a.name.toLowerCase().includes(accessorySearch.toLowerCase())
  );

  const createCategoryMutation = useMutation({
    mutationFn: async (name: string) => {
      const res = await apiRequest("POST", "/api/masters/accessory-categories", { name });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [api.masters.accessories.categories.list.path] });
      toast({ title: "Category added successfully" });
    }
  });

  const [showAddAccessoryDialog, setShowAddAccessoryDialog] = useState(false);
  const [newAccessoryData, setNewAccessoryData] = useState({
    category: "",
    name: "",
    price: "",
    quantity: "100"
  });

  const createAccessoryMutation = useMutation({
    mutationFn: async (data: { category: string, name: string, price: number, quantity: number }) => {
      // First ensure the category exists in the AccessoryCategory collection
      try {
        await apiRequest("POST", "/api/masters/accessory-categories", { name: data.category });
      } catch (e) {
        // Ignore if category already exists
        console.log("Category might already exist or failed to create:", e);
      }
      const res = await apiRequest("POST", "/api/masters/accessories", data);
      return res.json();
    },
    onSuccess: (newItem) => {
      queryClient.invalidateQueries({ queryKey: [api.masters.accessories.list.path] });
      queryClient.invalidateQueries({ queryKey: [api.masters.accessories.categories.list.path] });
      toast({ title: "Accessory added successfully" });
      setShowAddAccessoryDialog(false);
      
      // Automatically select and add the newly created accessory to the job
      setSelectedAccessoryCategory(newItem.category);
      setSelectedAccessory(newItem.id);
      
      // Small delay to ensure state updates before adding
      setTimeout(() => {
        appendAccessory({
          accessoryId: newItem.id,
          id: newItem.id,
          name: newItem.name,
          price: newItem.price,
          quantity: 1,
          business: "Auto Gamma"
        } as any);
        setSelectedAccessory("");
      }, 100);
    }
  });
  const [showBusinessDialog, setShowBusinessDialog] = useState(false);
  const [servicesExpanded, setServicesExpanded] = useState(isSelfKiosk);
  const [ppfExpanded, setPpfExpanded] = useState(isSelfKiosk);
  const [paintingDentingExpanded, setPaintingDentingExpanded] = useState(false);
  const [accessoriesExpanded, setAccessoriesExpanded] = useState(isSelfKiosk);
  const [serviceHsn, setServiceHsn] = useState("");
  const [ppfHsn, setPpfHsn] = useState("");
  const [accessoryHsn, setAccessoryHsn] = useState("");
  const [hasGst, setHasGst] = useState(false);
  const [gstNumber, setGstNumber] = useState("");
  const [ppfTouchupMode, setPpfTouchupMode] = useState(false);
  const [ppfTouchupPrice, setPpfTouchupPrice] = useState(0);
  const [additionalPpfTotal, setAdditionalPpfTotal] = useState("");
  const ppfItemsInForm = form.watch("ppfs") || [];
  const selectedPpfWarrantyKey = ppfTouchupMode ? "Touchup" : selectedWarranty;
  const selectedPpfAlreadyInJob = ppfItemsInForm.some((item: any) =>
    String(item.ppfId || item.id || item._id) === String(selectedPPF) &&
    String(item.warranty || "") === String(selectedPpfWarrantyKey || ""),
  );
  const isAddingAdditionalPpf =
    Boolean(selectedPPF) && ppfItemsInForm.length > 0 && !selectedPpfAlreadyInJob;

  useEffect(() => {
    setAdditionalPpfTotal("");
  }, [selectedPPF, selectedWarranty, ppfTouchupMode]);

  useEffect(() => {
    if (selectedPPF) {
      const p = ppfMasters.find(m => m.id === selectedPPF);
      setPpfHsn(p?.hsnCode || "");
    } else {
      setPpfHsn("");
    }
  }, [selectedPPF, ppfMasters]);

  useEffect(() => {
    if (selectedAccessory) {
      const a = accessories.find(m => m.id === selectedAccessory);
      setAccessoryHsn(a?.hsnCode || "");
    } else {
      setAccessoryHsn("");
    }
  }, [selectedAccessory, accessories]);

  const [laborBusiness, setLaborBusiness] = useState<string>("Auto Gamma");
  const [discountBusiness, setDiscountBusiness] = useState<string>("Auto Gamma");
  const [discountSplit, setDiscountSplit] = useState<{ autoGamma: number; agnx: number }>({ autoGamma: 0, agnx: 0 });
  const [discountType, setDiscountType] = useState<"Total" | "Split">("Total");

  // Update discount split when total discount changes if in Total mode
  useEffect(() => {
    if (discountType === "Total") {
      const totalDiscount = form.getValues("discount");
      setDiscountSplit({ autoGamma: totalDiscount, agnx: 0 });
    }
  }, [form.watch("discount"), discountType]);
  const [businessAssignments, setBusinessAssignments] = useState<Record<string, string>>({});
  const [pendingFormData, setPendingFormData] = useState<any>(null);
  const [markAsPaid, setMarkAsPaid] = useState(false);
  const [payments, setPayments] = useState<{ amount: string; method: string; date: string }[]>([
    { amount: "", method: "Cash", date: new Date().toISOString().split("T")[0] }
  ]);
  const [perBusinessPayments, setPerBusinessPayments] = useState<Record<string, { amount: string; method: string; date: string }>>({});
  const updatePerBizPayment = (biz: string, field: string, value: string) => {
    setPerBusinessPayments(prev => ({
      ...prev,
      [biz]: {
        ...prev[biz],
        amount: prev[biz]?.amount ?? "",
        method: prev[biz]?.method ?? "Cash",
        date: prev[biz]?.date ?? new Date().toISOString().split("T")[0],
        [field]: value,
      }
    }));
  };

  const handleAddPayment = () => {
    setPayments([...payments, { amount: "", method: "Cash", date: new Date().toISOString().split("T")[0] }]);
  };

  const handleRemovePayment = (index: number) => {
    setPayments(payments.filter((_, i) => i !== index));
  };

  const handlePaymentChange = (index: number, field: string, value: any) => {
    const newPayments = [...payments];
    let finalValue = value;
    
    if (field === "amount") {
      // Remove any non-numeric characters except for the decimal point
      const sanitizedValue = String(value).replace(/[^0-9.]/g, "");
      finalValue = sanitizedValue;

      const totalEstimatedCost = [...form.getValues("services"), ...form.getValues("ppfs"), ...form.getValues("accessories")].reduce((acc, curr) => {
        const itemPrice = Number(curr.price || 0);
        const itemQty = Number(curr.quantity || 1);
        return acc + (itemPrice * itemQty);
      }, (form.getValues("paintingDenting") || []).reduce((sum, item) => sum + Number(item.price || 0), 0)) +
        Number(form.getValues("laborCharge") || 0) - Number(form.getValues("discount") || 0);
      const gstRate = Number(form.getValues("gst") || 0);
      const gstMode = form.getValues("gstMode") || "exclusive";
      const { totalAmount: totalEstimatedCostWithGst } = calculateGstAmounts(
        totalEstimatedCost,
        gstRate,
        gstMode,
      );
      
      const otherPaymentsTotal = payments.reduce((acc, p, i) => i === index ? acc : acc + Number(p.amount || 0), 0);
      const maxAllowed = Math.max(0, totalEstimatedCostWithGst - otherPaymentsTotal);
      
      if (Number(finalValue) > maxAllowed) {
        finalValue = maxAllowed;
      }
    }
    
    newPayments[index] = { ...newPayments[index], [field]: finalValue };
    setPayments(newPayments);
  };

  const getSingleBusinessInvoiceTotal = (business: string) => {
    const values = form.getValues();
    const subtotal = [
      ...(values.services || []),
      ...(values.ppfs || []),
      ...(values.accessories || []),
    ].reduce(
      (sum, item) => sum + (Number(item.price) || 0) * (Number(item.quantity) || 1),
      (values.paintingDenting || []).reduce((sum, item) => sum + (Number(item.price) || 0), 0),
    ) + Number(values.laborCharge || 0) - Number(values.discount || 0);
    const gstRate = business === "Auto Gamma" ? Number(values.gst || 0) : 0;
    return Math.max(0, Math.round(calculateGstAmounts(
      subtotal,
      gstRate,
      values.gstMode || "exclusive",
    ).totalAmount));
  };

  const handleAddService = () => {
    const s = chargeableServices.find(item => item.id === selectedService);
    const tech = technicians.find(t => t.id === selectedTechnician);
    const vehicleType = form.getValues("vehicleType");
    
    if (!vehicleType) {
      toast({
        title: "Vehicle Type Required",
        description: "Please select a Vehicle Type in the Vehicle Information section first.",
        variant: "destructive",
      });
      return;
    }

    const vehiclePricing = (s?.pricingByVehicleType as any[])?.find(p => p.vehicleType === vehicleType);
    const hasWarrantyOptions = vehiclePricing?.warrantyOptions && vehiclePricing.warrantyOptions.length > 0;

    let price = vehiclePricing?.price || 0;
    let serviceName = `${s?.name} (${vehicleType})`;
    let warranty: string | undefined;

    if (hasWarrantyOptions && selectedServiceWarranty) {
      const warrantyOpt = vehiclePricing.warrantyOptions.find((o: any) => o.warrantyName === selectedServiceWarranty);
      price = warrantyOpt?.price || 0;
      serviceName = `${s?.name} (${vehicleType} - ${selectedServiceWarranty})`;
      warranty = selectedServiceWarranty;
    }
    
    if (s) {
      appendService({ 
        serviceId: s.id!, 
        id: s.id!,
        name: serviceName,
        price,
        technician: tech?.name,
        hsnCode: serviceHsn || "",
        warranty,
      } as any);
      setSelectedService("");
      setSelectedTechnician("");
      setServiceHsn("");
      setSelectedServiceWarranty("");
    }
  };

  const handleAddPPF = () => {
    const p = ppfMasters.find(item => item.id === selectedPPF);
    const selectedRollId = String(selectedPPFRoll || "");
    const roll = p?.rolls?.find((r: any) => getPpfRollId(r) === selectedRollId);
    const rollId = getPpfRollId(roll) || selectedRollId;
    const tech = ppfTechnician;
    const vehicleType = form.getValues("vehicleType");

    if (!tech) {
      toast({
        title: "PPF technician required",
        description: "Select the technician responsible for this vehicle's PPF work.",
        variant: "destructive",
      });
      return;
    }

    if (!vehicleType) {
      toast({
        title: "Vehicle Type Required",
        description: "Please select a Vehicle Type in the Vehicle Information section first.",
        variant: "destructive",
      });
      return;
    }

    if (!rollId || !roll) {
      toast({
        title: "PPF Roll Required",
        description: "Please select a valid PPF roll before adding this item.",
        variant: "destructive",
      });
      return;
    }

    // Check if roll has enough quantity using real-time stock
    if (roll && rollQty > realTimeStock) {
      toast({
        title: "Insufficient Stock",
        description: `Selected roll only has ${realTimeStock} sqft remaining (accounting for other items in this job).`,
        variant: "destructive",
      });
      return;
    }

    const vehiclePricing = p?.pricingByVehicleType.find(v => v.vehicleType === vehicleType);
    const option = vehiclePricing?.options.find(o => o.warrantyName === selectedWarranty);
    const configuredPackagePrice = Number(option?.price) || 0;
    const sellCostForUsedArea = (Number(p?.sellCost) || 0) * (Number(rollQty) || 0);
    const standardPackagePrice = configuredPackagePrice > 0
      ? configuredPackagePrice
      : sellCostForUsedArea;
    
    if (p && (selectedWarranty || ppfTouchupMode)) {
      console.log('=== Adding PPF Roll ===');
      console.log('Selected PPF:', p);
      console.log('Selected Warranty:', selectedWarranty);
      console.log('Selected Roll:', roll);
      console.log('Quantity Used:', rollQty);

      const currentPPFs = [...form.getValues("ppfs")];
      console.log('Current PPF List in form:', currentPPFs);

      // Updated matching logic to be more robust during edits
      const existingPPFIndex = currentPPFs.findIndex(
        (field: any) => {
          const fieldPpfId = String(field.ppfId || field.id || field._id);
          const match = fieldPpfId === String(p.id) && String(field.warranty) === String(selectedWarranty);
          console.log(`Checking match for field:`, {
            fieldPpfId,
            pId: p.id,
            fieldWarranty: field.warranty,
            selectedWarranty,
            isMatch: match
          });
          return match;
        }
      );

      console.log('Found existing match index:', existingPPFIndex);
      const isAdditionalPpfEntry = currentPPFs.length > 0 && existingPPFIndex === -1;
      const enteredAdditionalTotal = Number(additionalPpfTotal);
      if (
        isAdditionalPpfEntry &&
        !freePpfWearAndTear &&
        !ppfTouchupMode &&
        (!additionalPpfTotal.trim() ||
          !Number.isFinite(enteredAdditionalTotal) ||
          enteredAdditionalTotal < 0)
      ) {
        toast({
          title: "Custom PPF amount required",
          description: "Enter the total charge for this additional PPF before adding it.",
          variant: "destructive",
        });
        return;
      }

      if (existingPPFIndex !== -1) {
        const existingField = currentPPFs[existingPPFIndex];
        
        const newRollUsed = (existingField.rollUsed || 0) + (rollQty || 0);
        
        const rollsUsed = existingField.rollsUsed || [];
        const existingRollIndex = rollsUsed.findIndex((r: any) => String(r.rollId) === rollId);
        
        if (existingRollIndex !== -1) {
          rollsUsed[existingRollIndex].rollUsed += (rollQty || 0);
        } else {
          rollsUsed.push({
            rollId,
            rollName: roll?.name || "Unknown Roll",
            rollUsed: rollQty || 0
          });
        }

        const existingCustomTotal = existingField.customTotalPrice == null
          ? undefined
          : Number(existingField.customTotalPrice);
        const effectivePrice = calculatePpfCharge({
          standardPrice: standardPackagePrice,
          customTotalPrice: existingCustomTotal,
          touchupMode: ppfTouchupMode,
          touchupPrice: ppfTouchupPrice,
          wearAndTearFree: freePpfWearAndTear,
        });
        const effectiveWarranty = ppfTouchupMode ? "Touchup" : selectedWarranty;
        let updatedName = ppfTouchupMode
          ? `${p.name} (Touchup)`
          : `${p.name} (${vehicleType} - ${selectedWarranty})`;
        const newRollDesc = `Quantity: ${rollQty}sqft (from ${roll?.name || 'Unknown Roll'})`;
        
        // Robust multi-line name parsing and rebuilding
        if (existingField.name.includes("Quantity:")) {
          const rollRegex = new RegExp(`Quantity: (\\d+(?:\\.\\d+)?)sqft \\(from ${roll?.name?.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') || 'Unknown Roll'}\\)`);
          const nameLines = existingField.name.split('\n');
          const header = nameLines[0];
          let quantitiesPart = nameLines.slice(1).join('\n');
          
          if (quantitiesPart.match(rollRegex)) {
            const rollMatch = quantitiesPart.match(rollRegex);
            const oldQty = parseFloat(rollMatch![1]);
            const newQtyForThisRoll = oldQty + (rollQty || 0);
            quantitiesPart = quantitiesPart.replace(rollRegex, `Quantity: ${newQtyForThisRoll}sqft (from ${roll?.name || 'Unknown Roll'})`);
            updatedName = `${header}\n${quantitiesPart}`;
          } else {
            updatedName = `${header}\n${quantitiesPart} , ${newRollDesc}`;
          }
        } else {
          updatedName = `${updatedName}\n${newRollDesc}`;
        }

        currentPPFs[existingPPFIndex] = {
          ...existingField,
          rollUsed: newRollUsed > 0 ? newRollUsed : undefined,
          rollsUsed: rollsUsed,
          name: updatedName,
          warranty: effectiveWarranty,
          technician: tech?.name || existingField.technician,
          technicianId: tech?.id || existingField.technicianId,
          standardPrice: Number(existingField.standardPrice ?? standardPackagePrice),
          customTotalPrice: ppfTouchupMode ? undefined : existingCustomTotal,
          wearAndTearFree: freePpfWearAndTear,
          price: effectivePrice,
          hsnCode: ppfHsn || existingField.hsnCode || ""
        };
        form.setValue("ppfs", currentPPFs);
      } else {
        const standardPriceForItem = ppfTouchupMode ? ppfTouchupPrice : standardPackagePrice;
        const customTotalPrice = isAdditionalPpfEntry &&
          !ppfTouchupMode &&
          !freePpfWearAndTear
          ? enteredAdditionalTotal
          : undefined;
        const effectivePrice = calculatePpfCharge({
          standardPrice: standardPriceForItem,
          customTotalPrice,
          touchupMode: ppfTouchupMode,
          touchupPrice: ppfTouchupPrice,
          wearAndTearFree: freePpfWearAndTear,
        });
        const effectiveWarranty = ppfTouchupMode ? "Touchup" : selectedWarranty;
        const entryName = ppfTouchupMode
          ? `${p.name} (Touchup)\nQuantity: ${rollQty}sqft (from ${roll?.name || 'Unknown Roll'})`
          : `${p.name} (${vehicleType} - ${selectedWarranty})\nQuantity: ${rollQty}sqft (from ${roll?.name || 'Unknown Roll'})`;
        appendPPF({ 
          ppfId: p.id!, 
          id: p.id!,
          name: entryName,
          rollId,
          rollName: roll?.name || "Unknown Roll",
          rollUsed: rollQty > 0 ? rollQty : undefined,
          rollsUsed: [{
            rollId,
            rollName: roll?.name || "Unknown Roll",
            rollUsed: rollQty || 0
          }],
            technicianId: tech?.id,
           standardPrice: standardPriceForItem,
           customTotalPrice,
           wearAndTearFree: freePpfWearAndTear,
            price: effectivePrice,
          technician: tech?.name,
          warranty: effectiveWarranty,
          hsnCode: ppfHsn || ""
        } as any);
      }
      setSelectedPPF("");
      setSelectedPPFRoll("");
      setSelectedWarranty("");
      setRollQty(0);
      setAdditionalPpfTotal("");
      setPpfHsn("");
      if (ppfTouchupMode) {
        setPpfTouchupMode(false);
        setPpfTouchupPrice(0);
      }
    }
  };

  const getEffectiveAccessoryPrice = (a: typeof accessories[number]) => {
    if (a.hasDualPricing) {
      if (accessoryWindowType === "4window") return a.price4Window || a.price;
      if (accessoryWindowType === "6window") return a.price6Window || a.price;
    }
    return a.price;
  };

  const getSelectedAccessoryUnitPrice = (a: typeof accessories[number]) => {
    if (isSunfilmCategory(a.category) && a.sunfilmOptions?.length) {
      const selectedOptions = a.sunfilmOptions.filter((option) =>
        selectedSunfilmSectionIds.includes(option.id),
      );
      return sunfilmSectionsTotal(selectedOptions);
    }
    return getEffectiveAccessoryPrice(a);
  };

  const handleAddAccessory = () => {
    const a = accessories.find(item => item.id === selectedAccessory);
    if (a) {
      const isSunfilmAccessory = isSunfilmCategory(a.category || selectedAccessoryCategory);
      const hasSectionPricing = isSunfilmAccessory && Boolean(a.sunfilmOptions?.length);
      const addingAdditionalSunfilm = isSunfilmAccessory && !hasSectionPricing && sunfilmAccessoryCount > 0;
      const enteredSunfilmTotal = Number(additionalSunfilmTotal);
      const selectedSections = hasSectionPricing
        ? (a.sunfilmOptions || []).filter((option) => selectedSunfilmSectionIds.includes(option.id))
        : [];

      if (hasSectionPricing && selectedSections.length === 0) {
        toast({
          title: "Select a Sunfilm section",
          description: "Choose at least one priced area before adding this Sunfilm.",
          variant: "destructive",
        });
        return;
      }

      if (hasSectionPricing && selectedSections.some((section, index) =>
        sunfilmSectionsConflict(selectedSections.slice(0, index), section),
      )) {
        toast({
          title: "Overlapping sections selected",
          description: "Choose either Front or its left/right sections, either Back or its left/right sections, or All by itself.",
          variant: "destructive",
        });
        return;
      }

      if (a.hasDualPricing && !hasSectionPricing && !accessoryWindowType) {
        toast({
          title: "Select Window Type",
          description: "Please select 4 Window or 6 Window pricing for this accessory.",
          variant: "destructive",
        });
        return;
      }

      if (
        addingAdditionalSunfilm &&
        (!additionalSunfilmTotal.trim() ||
          !Number.isFinite(enteredSunfilmTotal) ||
          enteredSunfilmTotal < 0)
      ) {
        toast({
          title: "Custom Sunfilm amount required",
          description: "Enter the total charge for this additional Sunfilm before adding it.",
          variant: "destructive",
        });
        return;
      }

      const usedInCurrentJob = accessoryFields.reduce((sum, field: any) => {
        if (field.accessoryId === selectedAccessory) {
          return sum + (Number(field.quantity) || 0);
        }
        return sum;
      }, 0);

      const originalQty = (jobToEdit?.accessories || []).reduce((sum: number, acc: any) => {
        const accessoryId = String(acc.accessoryId || acc.id || acc._id || "");
        return accessoryId === String(selectedAccessory)
          ? sum + (Number(acc.quantity) || 0)
          : sum;
      }, 0);

      const currentFormQty = accessoryFields.reduce((sum, field: any) => {
        if (field.accessoryId === selectedAccessory) {
          return sum + (Number(field.quantity) || 0);
        }
        return sum;
      }, 0);

      const effectiveAvailable = a.quantity + originalQty - currentFormQty;

       const shortage = Math.max(0, accessoryQty - Math.max(0, effectiveAvailable));

      const effectivePrice = hasSectionPricing
        ? sunfilmSectionsTotal(selectedSections)
        : getEffectiveAccessoryPrice(a);
      const windowLabel = !hasSectionPricing && a.hasDualPricing && accessoryWindowType
        ? ` (${accessoryWindowType === "4window" ? "4 Window" : "6 Window"})`
        : "";
      const sectionNames = selectedSections.map((section) => section.name);
      const sunfilmSectionLabel = sectionNames.length ? ` — ${sectionNames.join(", ")}` : "";

      const existingIndex = isSunfilmAccessory
        ? -1
        : accessoryFields.findIndex((field: any) => field.accessoryId === a.id);
      if (existingIndex !== -1) {
        const currentAccessories = [...form.getValues("accessories")];
        currentAccessories[existingIndex] = {
          ...currentAccessories[existingIndex],
          category: a.category,
          quantity: (Number(currentAccessories[existingIndex].quantity) || 0) + accessoryQty
        };
        form.setValue("accessories", currentAccessories);
      } else {
        const customTotalPrice = addingAdditionalSunfilm ? enteredSunfilmTotal : undefined;
        const quantity = Math.max(1, Number(accessoryQty) || 1);
        appendAccessory({ 
          accessoryId: a.id!, 
          id: a.id!,
          name: `${a.name}${windowLabel}${sunfilmSectionLabel}`,
          category: a.category,
          price: customTotalPrice === undefined ? effectivePrice : customTotalPrice / quantity,
          quantity,
          customTotalPrice,
          sunfilmSections: selectedSections.length ? selectedSections : undefined,
          hsnCode: accessoryHsn || ""
        } as any);
      }
       if (shortage > 0) {
         toast({
           title: "Accessory added to buffer",
           description: `${shortage} unit${shortage === 1 ? "" : "s"} will be tracked as pending stock.`,
         });
       }
      setSelectedAccessory("");
      setAccessoryQty(1);
      setAccessoryHsn("");
      setAccessoryWindowType("");
      setAdditionalSunfilmTotal("");
      setSelectedSunfilmSectionIds([]);
    }
  };

  const createJobMutation = useMutation({
    mutationFn: async (payload: any) => {
      console.log("Mutation starting - Payload:", payload);
      const method = jobId ? "PATCH" : "POST";
      const url = jobId ? `/api/job-cards/${jobId}` : "/api/job-cards";
      const res = await apiRequest(method, url, payload);
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/job-cards"] });
      queryClient.invalidateQueries({ queryKey: ["/api/job-cards", jobId] });
      queryClient.invalidateQueries({ queryKey: [api.masters.accessories.list.path] });
      queryClient.invalidateQueries({ queryKey: [api.masters.ppf.list.path] });
      queryClient.invalidateQueries({ queryKey: ["/api/invoices"] });
      if (quotationId) queryClient.invalidateQueries({ queryKey: ["/api/quotations"] });
      toast({
        title: quotationId && !isQuotationMode
          ? "Quotation converted"
          : jobId
            ? "Job Card Updated"
            : "Job Card Created",
        description: quotationId && !isQuotationMode
          ? "The quotation is being converted through the normal job-card and invoice process."
          : `Successfully ${jobId ? "updated" : "created"} the job card.`,
      });
      if (!isSelfKiosk && !quotationId) {
        setLocation("/job-cards");
      }
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    }
  });

  const createQuotationMutation = useMutation({
    mutationFn: async (payload: any) => {
      const method = quotationId ? "PATCH" : "POST";
      const path = quotationId ? `/api/quotations/${quotationId}` : "/api/quotations";
      const response = await apiRequest(method, path, payload);
      return await response.json();
    },
    onSuccess: (quotation) => {
      queryClient.invalidateQueries({ queryKey: ["/api/quotations"] });
      toast({
        title: quotationId ? "Quotation updated" : "Quotation saved",
        description: `${quotation.quotationNo} is saved as a draft. No job card, invoice, or stock change was created.`,
      });
      setLocation("/quotations");
    },
    onError: (error: Error) => {
      toast({
        title: "Unable to save quotation",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const onSubmit = async (data: JobCardFormValues) => {
    try {
      console.log("Form submitted with data:", data);
      
      const subtotal = [...data.services, ...data.ppfs.map(ppf => ({
        ...ppf,
        price: freePpfWearAndTear ? 0 : ppf.price,
      })), ...data.accessories].reduce((acc, curr) => {
        const itemPrice = Number(curr.price || 0);
        const itemQty = Number(curr.quantity || 1);
        return acc + (itemPrice * itemQty);
      }, data.paintingDenting.reduce((sum, item) => sum + Number(item.price || 0), 0)) +
        (Number(data.laborCharge) || 0) - (Number(data.discount) || 0);
      const gstRate = Number(data.gst || 0);
      const { totalAmount: totalEstimatedCost } = calculateGstAmounts(
        subtotal,
        gstRate,
        data.gstMode || "exclusive",
      );
      
      const payload = {
        ...data,
        licensePlate: String(data.licensePlate || "").toUpperCase().trim(),
        gstNumber: hasGst ? gstNumber : "",
        estimatedCost: totalEstimatedCost,
        status: jobToEdit?.status || "Pending",
        autoGammaDiscount: discountSplit.autoGamma,
        agnxDiscount: discountSplit.agnx,
        discount: (discountSplit.autoGamma || 0) + (discountSplit.agnx || 0),
        laborBusiness,
        accessories: data.accessories.map(a => ({
          ...a,
          quantity: Number(a.quantity || 1),
          accessoryId: a.accessoryId || a.id
        })),
        paintingDenting: data.paintingDenting.map(item => ({
          ...item,
          price: Number(item.price),
          business: item.business || "Auto Gamma",
        })),
        ppfs: data.ppfs.map((ppf: any) => {
          const ppfMaster = ppfMasters.find((master: any) =>
            String(master.id) === String(ppf.ppfId || ppf.id) ||
            (ppf.name && String(ppf.name).startsWith(String(master.name))),
          );
          const rollNameFromDescription = String(ppf.name || "").match(/\(from ([^)]+)\)/)?.[1] || "";
          const submittedRollName = String(ppf.rollName || rollNameFromDescription);
          const fallbackRoll = ppfMaster?.rolls?.find((masterRoll: any) =>
            String(masterRoll.name || "").trim().toLowerCase() === submittedRollName.trim().toLowerCase(),
          );
          const fallbackRollId = getPpfRollId(fallbackRoll);
          const sourceRolls = Array.isArray(ppf.rollsUsed) && ppf.rollsUsed.length > 0
            ? ppf.rollsUsed
            : ppf.rollId || ppf.rollName || fallbackRollId
              ? [ppf]
              : [];
          const rollsUsed = sourceRolls
            .map((roll: any) => {
              const rollName = String(roll.rollName || submittedRollName || "Unknown Roll");
              const matchingRoll = ppfMaster?.rolls?.find((masterRoll: any) =>
                String(masterRoll.name || "").trim().toLowerCase() === rollName.trim().toLowerCase(),
              );
              return {
                rollId: getPpfRollId(roll) || getPpfRollId(matchingRoll) || fallbackRollId,
                rollName,
                rollUsed: Number(roll.rollUsed ?? ppf.rollUsed ?? 0) || 0,
              };
            })
            .filter((roll: any) => roll.rollId && roll.rollUsed > 0);
          const rollUsed =
            rollsUsed.reduce((total: number, roll: any) => total + roll.rollUsed, 0) ||
            Number(ppf.rollUsed) ||
            0;
          return {
            ...ppf,
            id: ppf.id || ppf.ppfId,
            standardPrice: Number(ppf.standardPrice ?? ppf.price ?? 0),
            wearAndTearFree: freePpfWearAndTear || Boolean(ppf.wearAndTearFree),
            price: freePpfWearAndTear || ppf.wearAndTearFree ? 0 : Number(ppf.price) || 0,
            rollId: ppf.rollId || fallbackRollId || undefined,
            rollUsed,
            rollsUsed,
          };
        }),
      };

      // If it's an update, check what changed
      if (jobId && jobToEdit) {
        const businessFields = ["services", "ppfs", "accessories", "paintingDenting", "complimentaryItems", "laborCharge", "discount", "gst"] as const;
        const businessChanged = businessFields.some(field => {
          const formVal = data[field];
          const editVal = jobToEdit[field];
          
          if (field === "complimentaryItems") {
            const formItems = Array.isArray(formVal) ? formVal : [];
            const editItems = Array.isArray(editVal) ? editVal : [];
            const normalizeComplimentary = (items: any[]) => items.map(item => ({
              id: String(item.id || item._id || ""),
              name: String(item.name || ""),
            }));
            return JSON.stringify(normalizeComplimentary(formItems)) !==
              JSON.stringify(normalizeComplimentary(editItems));
          }

          // Special handling for arrays to compare content
          if (Array.isArray(formVal) && Array.isArray(editVal)) {
            if (formVal.length !== editVal.length) return true;
            // Compare items ignoring business assignment as that's what the popup sets
            return JSON.stringify(formVal.map(i => ({ ...i, business: undefined }))) !== 
                   JSON.stringify(editVal.map(i => ({ ...i, business: undefined })));
          }
          
          return String(formVal) !== String(editVal);
        });

        if (!businessChanged) {
          // Only basic details (Customer/Vehicle) changed, skip popup
          await createJobMutation.mutateAsync(payload);
          return;
        }
      }

      if (!showBusinessDialog) {
        setPendingFormData(payload);
        const assignments: Record<string, string> = {};
        data.services.forEach((item, i) => assignments[`service-${i}`] = item.business || "Auto Gamma");
        data.ppfs.forEach((item, i) => assignments[`ppf-${i}`] = item.business || "Auto Gamma");
        data.accessories.forEach((item, i) => assignments[`accessory-${i}`] = item.business || "Auto Gamma");
        data.paintingDenting.forEach((item, i) => {
          assignments[`paintingDenting-${i}`] = item.business || "Auto Gamma";
        });
        data.complimentaryItems.forEach((item, i) => {
          assignments[`complimentary-${i}`] = item.business || "Auto Gamma";
        });
        setBusinessAssignments(assignments);
        setShowBusinessDialog(true);
      } else if (!isQuotationMode) {
        await createJobMutation.mutateAsync(payload);
      }
    } catch (error) {
      console.error("Error in onSubmit:", error);
      toast({
        title: "Submission Error",
        description: "An unexpected error occurred. Please try again.",
        variant: "destructive",
      });
    }
  };

  const handleCompleteWithBusiness = () => {
    if (!pendingFormData) return;
    if (
      !isQuotationMode &&
      quotationId &&
      (pendingFormData.ppfs || []).some((ppf: any) => ppf.legacyRollSelectionRequired)
    ) {
      toast({
        title: "Select the PPF roll before converting",
        description: "This older quotation did not retain a usable roll ID. Remove and re-add the affected PPF item with the correct roll selected so stock is deducted from the right roll.",
        variant: "destructive",
      });
      return;
    }

    const laborCharge = Number(pendingFormData.laborCharge || 0);
    const discount = Number(pendingFormData.discount || 0);

    // Validate per-business payment amounts don't exceed invoice totals
    const activeBizSetValidate = new Set<string>();
    (pendingFormData.services || []).forEach((_: any, i: number) => activeBizSetValidate.add(businessAssignments[`service-${i}`] || "Auto Gamma"));
    (pendingFormData.ppfs || []).forEach((_: any, i: number) => activeBizSetValidate.add(businessAssignments[`ppf-${i}`] || "Auto Gamma"));
    (pendingFormData.accessories || []).forEach((_: any, i: number) => activeBizSetValidate.add(businessAssignments[`accessory-${i}`] || "Auto Gamma"));
    (pendingFormData.paintingDenting || []).forEach((_: any, i: number) => {
      activeBizSetValidate.add(businessAssignments[`paintingDenting-${i}`] || "Auto Gamma");
    });
    (pendingFormData.complimentaryItems || []).forEach((_: any, i: number) => activeBizSetValidate.add(businessAssignments[`complimentary-${i}`] || "Auto Gamma"));

    if (!isQuotationMode && activeBizSetValidate.size > 1) {
      const bizTotalsValidate: Record<string, number> = {};
      (pendingFormData.services || []).forEach((s: any, i: number) => {
        const biz = businessAssignments[`service-${i}`] || "Auto Gamma";
        bizTotalsValidate[biz] = (bizTotalsValidate[biz] || 0) + Number(s.price || 0);
      });
      (pendingFormData.ppfs || []).forEach((p: any, i: number) => {
        const biz = businessAssignments[`ppf-${i}`] || "Auto Gamma";
        bizTotalsValidate[biz] = (bizTotalsValidate[biz] || 0) + Number(p.price || 0);
      });
      (pendingFormData.accessories || []).forEach((a: any, i: number) => {
        const biz = businessAssignments[`accessory-${i}`] || "Auto Gamma";
        bizTotalsValidate[biz] = (bizTotalsValidate[biz] || 0) + (Number(a.price || 0) * (Number(a.quantity) || 1));
      });
      (pendingFormData.paintingDenting || []).forEach((item: any, i: number) => {
        const biz = businessAssignments[`paintingDenting-${i}`] || "Auto Gamma";
        bizTotalsValidate[biz] = (bizTotalsValidate[biz] || 0) + Number(item.price || 0);
      });
      (pendingFormData.complimentaryItems || []).forEach((_: any, i: number) => {
        const biz = businessAssignments[`complimentary-${i}`] || "Auto Gamma";
        if (bizTotalsValidate[biz] === undefined) bizTotalsValidate[biz] = 0;
      });
      if (laborCharge > 0 && laborBusiness) {
        bizTotalsValidate[laborBusiness] = (bizTotalsValidate[laborBusiness] || 0) + laborCharge;
      }
      const gstRate = Number(pendingFormData.gst || 0);
      const gstMode = pendingFormData.gstMode || "exclusive";
      Object.keys(bizTotalsValidate).forEach((biz) => {
        const businessDiscount =
          discountBusiness === "Split"
            ? biz === "Auto Gamma"
              ? Number(discountSplit.autoGamma) || 0
              : Number(discountSplit.agnx) || 0
            : discountBusiness === biz
              ? discount
              : 0;
        const businessSubtotal = Math.max(0, bizTotalsValidate[biz] - businessDiscount);
        bizTotalsValidate[biz] = calculateGstAmounts(
          businessSubtotal,
          biz === "Auto Gamma" ? gstRate : 0,
          gstMode,
        ).totalAmount;
      });

      for (const biz of Array.from(activeBizSetValidate)) {
        const paid = Number(perBusinessPayments[biz]?.amount) || 0;
        const total = bizTotalsValidate[biz] || 0;
        if (paid > total) {
          toast({
            title: "Invalid Payment Amount",
            description: `Payment for ${biz} (₹${paid.toLocaleString()}) cannot exceed the invoice total (₹${total.toLocaleString()}).`,
            variant: "destructive",
          });
          return;
        }
      }
    }

    const businessesPresent = new Set(
      Object.entries(businessAssignments)
        .filter(([key]) => !key.startsWith("complimentary-"))
        .map(([, business]) => business),
    );
    if (laborCharge > 0) businessesPresent.add(laborBusiness);
    (pendingFormData.paintingDenting || []).forEach((_: any, i: number) => {
      businessesPresent.add(businessAssignments[`paintingDenting-${i}`] || "Auto Gamma");
    });

    if (discount > 0) {
      if (discountBusiness === "Split") {
        const splitTotal = Number(discountSplit.autoGamma) + Number(discountSplit.agnx);
        if (Math.abs(splitTotal - discount) > 0.01) {
          toast({
            title: "Invalid Split",
            description: `Split discount total (₹${splitTotal.toLocaleString()}) must equal total discount (₹${discount.toLocaleString()}).`,
            variant: "destructive",
          });
          return;
        }
        if (discountSplit.autoGamma > 0 && !businessesPresent.has("Auto Gamma")) {
          toast({
            title: "Invalid Split",
            description: "Auto Gamma discount split specified but no items are assigned to Auto Gamma.",
            variant: "destructive",
          });
          return;
        }
        if (discountSplit.agnx > 0 && !businessesPresent.has("AGNX")) {
          toast({
            title: "Invalid Split",
            description: "AGNX discount split specified but no items are assigned to AGNX.",
            variant: "destructive",
          });
          return;
        }
      } else {
        if (discountBusiness === "Auto Gamma" && !businessesPresent.has("Auto Gamma")) {
          toast({
            title: "Invalid Assignment",
            description: "Discount assigned to Auto Gamma but no items are assigned to Auto Gamma.",
            variant: "destructive",
          });
          return;
        }

        if (discountBusiness === "AGNX" && !businessesPresent.has("AGNX")) {
          toast({
            title: "Invalid Assignment",
            description: "Discount assigned to AGNX but no items are assigned to AGNX.",
            variant: "destructive",
          });
          return;
        }
      }
    }

    const autoGammaDiscount = discountBusiness === "Split" ? (Number(discountSplit.autoGamma) || 0) : (discountBusiness === "Auto Gamma" ? discount : 0);
    const agnxDiscount = discountBusiness === "Split" ? (Number(discountSplit.agnx) || 0) : (discountBusiness === "AGNX" ? discount : 0);

    const formattedData = {
      ...pendingFormData,
      services: (pendingFormData.services || []).map((s: any, i: number) => ({ 
        ...s, 
        price: Number(s.price),
        business: businessAssignments[`service-${i}`] || "Auto Gamma"
      })),
      ppfs: (pendingFormData.ppfs || []).map((p: any, i: number) => ({ 
        ...p, 
        price: Number(p.price),
        business: businessAssignments[`ppf-${i}`] || "Auto Gamma"
      })),
      accessories: (pendingFormData.accessories || []).map((a: any, i: number) => ({ 
        ...a, 
        price: Number(a.price),
        business: businessAssignments[`accessory-${i}`] || "Auto Gamma"
      })),
      paintingDenting: (pendingFormData.paintingDenting || []).map((item: any, i: number) => ({
        ...item,
        price: Number(item.price),
        business: businessAssignments[`paintingDenting-${i}`] || "Auto Gamma",
      })),
      complimentaryItems: (pendingFormData.complimentaryItems || []).map((item: any, i: number) => ({
        ...item,
        business: businessAssignments[`complimentary-${i}`] || "Auto Gamma",
      })),
      isPaid: markAsPaid,
      payments: markAsPaid
        ? payments.map((p: any) => ({ ...p, amount: Number(p.amount) || 0 })).filter((p: any) => p.amount > 0)
        : [],
      perBusinessPayments: Object.fromEntries(
        Object.entries(perBusinessPayments).map(([biz, d]) => [biz, { ...d, amount: Number(d.amount) || 0 }])
      ),
      laborCharge: laborCharge,
      laborBusiness: laborBusiness,
      discount: discount,
      autoGammaDiscount: autoGammaDiscount,
      agnxDiscount: agnxDiscount,
      gst: Number(pendingFormData.gst),
    };

    if (isQuotationMode) {
      const documents = buildQuotationDocuments(formattedData, businessAssignments);
      if (documents.length === 0) {
        toast({
          title: "Quotation has no items",
          description: "Add at least one service, product, or labor charge before saving a quotation.",
          variant: "destructive",
        });
        return;
      }
      createQuotationMutation.mutate({
        customerName: formattedData.customerName,
        phoneNumber: formattedData.phoneNumber,
        emailAddress: formattedData.emailAddress || "",
        customerGstNumber: hasGst ? gstNumber : "",
        vehicleMake: formattedData.make,
        vehicleModel: formattedData.model,
        vehicleYear: formattedData.year || "",
        licensePlate: formattedData.licensePlate,
        vehicleType: formattedData.vehicleType || "",
        documents,
        sourceData: {
          ...formattedData,
          hasGst,
          gstNumber,
          freePpfWearAndTear,
          discountBusiness,
          discountSplit,
          businessAssignments,
        },
        date: formattedData.date || new Date().toISOString().slice(0, 10),
        status: "draft",
      });
      setShowBusinessDialog(false);
      return;
    }

    // Fix: Pass the split discounts to invoice generation
    const generateInvoices = async (jobId: string) => {
      // Logic for creating invoices is now handled on the server within storage.createJobCard/updateJobCard
      // This client-side call is redundant and removed to avoid conflicts
      console.log("Invoices generated on server for job:", jobId);
    };

    createJobMutation.mutate(formattedData, {
      onSuccess: async (data) => {
        generateInvoices(data.id || jobId);
        if (quotationId) {
          try {
            await apiRequest("PATCH", `/api/quotations/${quotationId}`, {
              status: "converted",
              convertedJobCardId: data.id || "",
            });
            queryClient.invalidateQueries({ queryKey: ["/api/quotations"] });
          } catch (error: any) {
            toast({
              title: "Job card created; quotation status not updated",
              description: error?.message || "Check the Quotations page before retrying conversion.",
              variant: "destructive",
            });
          }
          setLocation("/job-cards");
          return;
        }
        setLocation(isSelfKiosk ? `/invoice/${data.id || jobId}?kiosk=1` : "/invoice");
      }
    });
    setShowBusinessDialog(false);
  };

  const realTimeStock = (() => {
    if (!selectedPPF || !selectedPPFRoll) return 0;
    const p = ppfMasters.find(item => item.id === selectedPPF);
    const roll = p?.rolls?.find((r: any) => (r._id?.toString() === selectedPPFRoll) || (r.id?.toString() === selectedPPFRoll));
    if (!roll) return 0;
    
    const usedInCurrentJob = (form.watch("ppfs") || []).reduce((acc: number, field: any) => {
      if (field.rollId === selectedPPFRoll) {
        return acc + (Number(field.rollUsed) || 0);
      }
      return acc;
    }, 0);
    
    const usableStock = Math.max(0, Number(roll.stock) || 0);
    return usableStock - usedInCurrentJob;
  })();
  const { data: vehicleTypes = [] } = useQuery<any[]>({
    queryKey: [api.masters.vehicleTypes.list.path],
  });
  const { data: accessoryCategories = [] } = useQuery<any[]>({
    queryKey: [api.masters.accessories.categories.list.path],
  });

  const goToKioskStep = async (nextStep: number) => {
    if (!isSelfKiosk) return;

    if (nextStep > kioskStep) {
      if (kioskStep === 1) {
        const valid = await form.trigger([
          "phoneNumber",
          "customerName",
          "referralSource",
          "make",
          "model",
          "licensePlate",
          "vehicleType",
          "date",
        ]);
        if (!valid) {
          toast({
            title: "Complete customer and vehicle details",
            description: "Please fill the required fields before continuing.",
            variant: "destructive",
          });
          return;
        }
      }

      if (kioskStep === 2) {
        const hasSelectedWork =
          form.getValues("services").length > 0 ||
          form.getValues("ppfs").length > 0 ||
          form.getValues("accessories").length > 0 ||
          Number(form.getValues("laborCharge") || 0) > 0;
        if (!hasSelectedWork) {
          toast({
            title: "Add at least one service",
            description: "Select a service, PPF, accessory, or labor charge before billing.",
            variant: "destructive",
          });
          return;
        }
      }
    }

    setKioskStep(Math.max(1, Math.min(3, nextStep)));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  if (isSelfKiosk && kioskScreen === "home") {
    return (
      <SelfKioskHome
        onOpenInquiry={() => setKioskScreen("inquiry")}
        onOpenInvoices={() => {
          setIsOpeningInvoicesFromHome(true);
          setViewingKioskInvoice(null);
          setKioskInvoiceSearch("");
          setKioskInvoicePage(1);
          setKioskScreen("checkin");
          setIsKioskInvoicesOpen(true);
        }}
        onOpenTicket={() => setKioskScreen("ticket")}
        onOpenExpenses={() => setKioskScreen("expenses")}
        onOpenAppointments={() => setKioskScreen("appointments")}
        onOpenWarranty={() => setKioskScreen("warranty")}
        onStartCheckIn={() => setKioskScreen("checkin")}
      />
    );
  }

  if (isSelfKiosk && kioskScreen === "inquiry") {
    return <SelfKioskInquiry onBack={() => setKioskScreen("home")} />;
  }

  if (isSelfKiosk && kioskScreen === "ticket") {
    return <SelfKioskTicket onBack={() => setKioskScreen("home")} />;
  }

  if (isSelfKiosk && kioskScreen === "expenses") {
    return <ExpensesPage onBack={() => setKioskScreen("home")} />;
  }

  if (isSelfKiosk && kioskScreen === "appointments") {
    return <SelfKioskAppointments onBack={() => setKioskScreen("home")} />;
  }

  if (isSelfKiosk && kioskScreen === "warranty") {
    return <SelfKioskWarranty onBack={() => setKioskScreen("home")} />;
  }

  if (quotationId && isLoadingQuotation) {
    return (
      <Layout>
        <div className="flex min-h-[50vh] items-center justify-center gap-3 text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin" /> Loading quotation details...
        </div>
      </Layout>
    );
  }

  if (quotationId && (hasQuotationLoadError || !quotationToEdit)) {
    return (
      <Layout>
        <div className="mx-auto max-w-xl py-16 text-center">
          <p className="font-semibold text-red-600">Unable to load this quotation.</p>
          <Button className="mt-4" variant="outline" onClick={() => setLocation("/quotations")}>Back to Quotations</Button>
        </div>
      </Layout>
    );
  }

  const kioskStepLabels = ["Customer & Vehicle", "Services & Products", "Billing"];

  const pageContent = (
      <div className={`${isSelfKiosk ? "kiosk-form mx-auto min-h-[100dvh] w-full max-w-5xl space-y-4 overflow-x-clip px-3 py-4 sm:space-y-6 sm:px-5 sm:py-5 lg:px-8" : "space-y-6 max-w-5xl mx-auto pb-12"}`}>
        <div className="flex items-start gap-3 sm:gap-4">
          {isSelfKiosk ? (
            <Button
              variant="outline"
              size="icon"
              onClick={() => setKioskScreen("home")}
              className="mt-0 shrink-0"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
          ) : (
              <Button
              variant="outline"
              size="icon"
                onClick={() => setLocation(quotationId || isQuotationMode ? "/quotations" : "/job-cards")}
              className="mt-1 shrink-0"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
          )}
          <div className="min-w-0">
            <h1 className="text-xl font-bold leading-tight text-foreground sm:text-2xl">
              {isSelfKiosk
                ? "Customer Self-Service Check-In"
                : jobId
                  ? "Edit Job Card"
                  : quotationId
                    ? isQuotationMode
                      ? "Edit Quotation Draft"
                      : "Create Job Card from Quotation"
                  : isQuotationMode
                    ? "Create Quotation Draft"
                    : "Create New Job Card"}
            </h1>
            <p className="mt-1 text-xs leading-4 text-muted-foreground sm:text-sm sm:leading-5">
              {isSelfKiosk
                ? "Enter your details first. Our service advisor will complete the service and billing."
                : isResellMode
                  ? "Enter reseller customer details, then add PPF or accessories. Vehicle and service information is not needed."
                : jobId
                  ? `Updating details for job card ${jobToEdit?.jobNo || ""}`
                  : quotationId
                    ? isQuotationMode
                      ? `Update draft ${quotationToEdit?.quotationNo || ""} or switch off to create a job card.`
                      : `Creating a job card from quotation ${quotationToEdit?.quotationNo || ""}.`
                  : isQuotationMode
                    ? "Prepare and save a quotation draft without creating a job card or invoice."
                    : "Fill in the details below to create a new service job card"}
            </p>
          </div>
        </div>

        {!isSelfKiosk && !jobId && !isResellMode && (
          <div className={`flex items-center justify-between gap-4 rounded-xl border p-4 transition-colors ${isQuotationMode ? "border-amber-300 bg-amber-50" : "border-slate-200 bg-white"}`}>
            <div>
              <p className="font-semibold text-slate-900">
                {quotationId ? "Keep this as a quotation draft" : "Create as quotation draft"}
              </p>
              <p className="text-sm text-muted-foreground">
                {isQuotationMode
                  ? "Save changes to the quotation only. No job card, invoice, payment, or stock deduction will be created."
                  : quotationId
                    ? "Turn this off to create the actual job card and invoice from this quotation."
                    : "Turn this on to prepare a quotation instead of creating a job card."}
              </p>
            </div>
            <Switch
              checked={isQuotationMode}
              onCheckedChange={setIsQuotationMode}
              aria-label={quotationId ? "Keep this as a quotation draft" : "Create as quotation draft"}
              data-testid="switch-quotation-mode"
            />
          </div>
        )}

        {!isSelfKiosk && !jobId && !quotationId && !isQuotationMode && (
          <div className={`flex items-center justify-between gap-4 rounded-xl border p-4 transition-colors ${isResellMode ? "border-violet-300 bg-violet-50" : "border-slate-200 bg-white"}`}>
            <div>
              <p className="font-semibold text-slate-900">Reseller Sale</p>
              <p className="text-sm text-muted-foreground">
                {isResellMode
                  ? "Vehicle, service, labor, and painting sections are hidden. Only reseller, PPF, and accessory details are collected."
                  : "Turn this on to record a reseller purchase without vehicle details or service charges."}
              </p>
            </div>
            <Switch
              checked={isResellMode}
              onCheckedChange={setIsResellMode}
              aria-label="Create a reseller sale"
              data-testid="switch-reseller-sale-mode"
            />
          </div>
        )}

        {isSelfKiosk && (
          <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-red-100 bg-white p-1.5 shadow-sm sm:gap-2 sm:p-2">
            {kioskStepLabels.map((label, index) => {
              const step = index + 1;
              const active = kioskStep === step;
              const complete = kioskStep > step;
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => step < kioskStep && goToKioskStep(step)}
                  className={`min-h-12 min-w-0 rounded-lg px-1.5 py-2 text-center text-[10px] font-bold leading-tight transition-colors sm:px-2 sm:text-[11px] ${
                    active
                      ? "bg-red-600 text-white"
                      : complete
                        ? "bg-red-50 text-red-700"
                        : "bg-slate-50 text-slate-400"
                  }`}
                >
                  <span className="block text-[9px] uppercase tracking-wider sm:text-[10px]">Step {step}</span>
                  {label}
                </button>
              );
            })}
          </div>
        )}

        <div className={isResellMode ? "hidden" : undefined}>
        <Dialog
          open={isKioskInvoicesOpen}
          onOpenChange={(open) => {
            setIsKioskInvoicesOpen(open);
            if (!open) {
              setViewingKioskInvoice(null);
              if (isOpeningInvoicesFromHome) {
                setIsOpeningInvoicesFromHome(false);
                setKioskScreen("home");
              }
            }
          }}
        >
          <DialogContent className="max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-5xl overflow-y-auto overscroll-contain">
            <DialogHeader>
              <DialogTitle>
                {viewingKioskInvoice ? `Invoice #${viewingKioskInvoice.invoiceNo}` : "Invoices"}
              </DialogTitle>
            </DialogHeader>
            {viewingKioskInvoice ? (
              <div className="space-y-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setViewingKioskInvoice(null)}
                  data-testid="button-self-kiosk-back-to-invoices"
                >
                  <ChevronLeft className="mr-2 h-4 w-4" />
                  Back to Invoices
                </Button>
                <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
                  <PrintableInvoice
                    invoice={viewingKioskInvoice}
                    elementId={`self-kiosk-invoice-${viewingKioskInvoice.id}`}
                  />
                </div>
                <DialogFooter className="border-t pt-4">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setViewingKioskInvoice(null)}
                    data-testid="button-close-self-kiosk-invoice"
                  >
                    Close
                  </Button>
                  <Button
                    type="button"
                    className="bg-red-600 text-white hover:bg-red-700"
                    onClick={handleKioskInvoicePrint}
                    data-testid="button-print-self-kiosk-invoice"
                  >
                    <Printer className="mr-2 h-4 w-4" />
                    Print Invoice
                  </Button>
                  <Button
                    type="button"
                    className="bg-red-600 text-white hover:bg-red-700"
                    onClick={() => void handleSendKioskInvoice(viewingKioskInvoice)}
                    disabled={Boolean(sendingKioskInvoiceId)}
                    data-testid="button-send-self-kiosk-invoice"
                  >
                    {sendingKioskInvoiceId === viewingKioskInvoice.id
                      ? <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      : <Send className="mr-2 h-4 w-4" />}
                    {sendingKioskInvoiceId === viewingKioskInvoice.id ? "Sending..." : "Send"}
                  </Button>
                </DialogFooter>
              </div>
            ) : (
              <div className="space-y-4">
                <Input
                  value={kioskInvoiceSearch}
                  onChange={(event) => {
                    setKioskInvoiceSearch(event.target.value);
                    setKioskInvoicePage(1);
                  }}
                  placeholder="Search invoice number, customer, phone, or business"
                  aria-label="Search invoices"
                  data-testid="input-self-kiosk-invoice-search"
                />
                {isLoadingKioskInvoices ? (
                  <div className="py-10 text-center text-sm text-slate-500">Loading invoices...</div>
                ) : hasKioskInvoicesError ? (
                  <div className="space-y-3 py-10 text-center text-sm text-slate-500">
                    <p>Could not load invoices.</p>
                    <Button type="button" variant="outline" onClick={() => void refetchKioskInvoices()}>
                      Try Again
                    </Button>
                  </div>
                ) : filteredKioskInvoices.length === 0 ? (
                  <div className="py-10 text-center text-sm text-slate-500">
                    {kioskInvoices.length === 0 ? "No invoices found." : "No invoices match your search."}
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="divide-y rounded-lg border border-slate-200">
                      {pagedKioskInvoices.map((invoice) => (
                        <div
                          key={invoice.id}
                          className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900">Invoice #{invoice.invoiceNo}</p>
                            <p className="text-sm text-slate-600">{invoice.customerName} · {invoice.business}</p>
                            <p className="text-xs text-slate-500">
                              {invoice.phoneNumber} · {invoice.date || "Date unavailable"}
                            </p>
                          </div>
                          <div className="flex items-center justify-between gap-3 sm:justify-end">
                            <span className="font-semibold text-slate-900">
                              ₹{Number(invoice.totalAmount || 0).toLocaleString("en-IN")}
                            </span>
                            <Button
                              type="button"
                              variant="outline"
                              onClick={() => setViewingKioskInvoice(invoice)}
                              data-testid={`button-view-self-kiosk-invoice-${invoice.id}`}
                            >
                              View
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                    <TicketPagination
                      itemLabel="invoices"
                      page={kioskInvoicePage}
                      total={filteredKioskInvoices.length}
                      onPageChange={setKioskInvoicePage}
                    />
                  </div>
                )}
              </div>
            )}
          </DialogContent>
        </Dialog>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 sm:space-y-6">
            {(!isSelfKiosk || kioskStep === 1) && (
              <>
            {/* Customer Information Section */}
            <Card className="border-slate-200">
              <CardHeader className="border-b bg-slate-50/50 px-4 py-3 sm:px-6 sm:py-4">
                <div className="flex items-center gap-2">
                  <User className="h-5 w-5 text-red-600" />
                  <CardTitle className="text-lg font-bold">Customer Information</CardTitle>
                </div>
              </CardHeader>
              <CardContent className="space-y-4 p-4 sm:p-6">
                <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6">
                  <FormField
                    control={form.control}
                    name="phoneNumber"
                    render={({ field }) => (
                      <FormItem className="min-w-0">
                        <FormLabel className="text-sm font-semibold text-slate-700">Phone Number *</FormLabel>
                        <FormControl>
                          <Input 
                            placeholder="10-digit number" 
                            {...field} 
                            maxLength={10}
                            onChange={(e) => {
                              const value = e.target.value.replace(/\D/g, "");
                              field.onChange(value);
                            }}
                            className={`h-11 ${form.formState.errors.phoneNumber ? "border-red-500 ring-1 ring-red-500 bg-red-50" : ""}`} 
                          />
                        </FormControl>
                        {isFetchingCustomer && (
                          <p className="text-xs text-slate-500 mt-1">Fetching...</p>
                        )}
                        {form.formState.errors.phoneNumber && (
                          <p className="text-xs font-bold text-red-600 mt-1">
                            {form.formState.errors.phoneNumber.message}
                          </p>
                        )}
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="customerName"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-sm font-semibold text-slate-700">Customer Name *</FormLabel>
                        <FormControl>
                          <Input 
                            placeholder="John Doe" 
                            {...field} 
                            onChange={(e) => {
                              const val = e.target.value;
                              const transformed = val.split(' ').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
                              field.onChange(transformed);
                            }}
                            className={`h-11 ${form.formState.errors.customerName ? "border-red-500 ring-1 ring-red-500 bg-red-50" : ""}`} 
                          />
                        </FormControl>
                        {form.formState.errors.customerName && (
                          <p className="text-xs font-bold text-red-600 mt-1">
                            {form.formState.errors.customerName.message}
                          </p>
                        )}
                      </FormItem>
                    )}
                  />
                </div>
                <FormField
                  control={form.control}
                  name="emailAddress"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-sm font-semibold text-slate-700">Email Address</FormLabel>
                      <FormControl>
                        <Input placeholder="john@example.com" {...field} className="h-11" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      id="hasGst"
                      checked={hasGst}
                      onChange={(e) => {
                        setHasGst(e.target.checked);
                        if (!e.target.checked) setGstNumber("");
                      }}
                      className="h-4 w-4 rounded border-gray-300 text-red-600"
                    />
                    <label htmlFor="hasGst" className="text-sm font-semibold text-slate-700 cursor-pointer">
                      Customer has GST number
                    </label>
                  </div>
                  {hasGst && (
                    <Input
                      placeholder="Enter GST number (e.g. 27AAPFU0939F1ZV)"
                      value={gstNumber}
                      onChange={(e) => setGstNumber(e.target.value.toUpperCase())}
                      className="h-11"
                    />
                  )}
                </div>
                  <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6 xl:grid-cols-3">
                  <FormField
                    control={form.control}
                    name="date"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-sm font-semibold text-slate-700">Job Date *</FormLabel>
                        <FormControl>
                          <Input 
                            type="date" 
                            {...field} 
                            className={`h-11 w-full min-w-0 max-w-full px-2 text-sm ${form.formState.errors.date ? "border-red-500 ring-1 ring-red-500 bg-red-50" : ""}`}
                          />
                        </FormControl>
                        {form.formState.errors.date && (
                          <p className="text-xs font-bold text-red-600 mt-1">
                            {form.formState.errors.date.message}
                          </p>
                        )}
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="referralSource"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-sm font-semibold text-slate-700">How did you hear about us?</FormLabel>
                        <Select 
                          onValueChange={field.onChange} 
                          value={field.value || ""}
                        >
                          <FormControl>
                            <SelectTrigger className={`h-11 ${form.formState.errors.referralSource ? "border-red-500 ring-1 ring-red-500 bg-red-50" : ""}`}>
                              <SelectValue placeholder="Select referral source" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="Google Search">Google Search</SelectItem>
                            <SelectItem value="Social Media">Social Media</SelectItem>
                            <SelectItem value="Friend/Family">Friend/Family</SelectItem>
                            <SelectItem value="Advertisement">Advertisement</SelectItem>
                            <SelectItem value="Walk-in">Walk-in</SelectItem>
                          </SelectContent>
                        </Select>
                        {form.formState.errors.referralSource && (
                          <p className="text-xs font-bold text-red-600 mt-1">
                            {form.formState.errors.referralSource.message}
                          </p>
                        )}
                      </FormItem>
                    )}
                  />
                    {form.watch("referralSource") === "Friend/Family" && (
                      <div className="contents">
                        <FormField
                          control={form.control}
                          name="referrerName"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel className="text-sm font-semibold text-slate-700">Referrer's Name</FormLabel>
                              <FormControl>
                                <Input placeholder="Enter name of the person who referred" {...field} className="h-11" />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        <FormField
                          control={form.control}
                          name="referrerPhone"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel className="text-sm font-semibold text-slate-700">Referrer's Phone Number</FormLabel>
                              <FormControl>
                                <Input 
                                  placeholder="10-digit mobile number" 
                                  {...field} 
                                  className="h-11" 
                                  maxLength={10}
                                  onChange={(e) => {
                                    const value = e.target.value.replace(/\D/g, "");
                                    field.onChange(value);
                                  }}
                                />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </div>
                    )}
                  </div>
              </CardContent>
            </Card>

            {/* Vehicle Information Section */}
            <Card className="border-slate-200">
              <CardHeader className="border-b bg-slate-50/50 px-4 py-3 sm:px-6 sm:py-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-2 shrink-0">
                    <Car className="h-5 w-5 text-red-600" />
                    <CardTitle className="text-lg font-bold">Vehicle Information</CardTitle>
                  </div>
                  {/* Inline vehicle selector — only for new job cards when customer exists */}
                  {!jobId && fetchedCustomerVehicles.length > 0 && (
                    <div className="flex w-full min-w-0 flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
                      <select
                        value={selectedVehicleKey}
                        onChange={(e) => {
                          const key = e.target.value;
                          if (key === "__new__") {
                            setSelectedVehicleKey("__new__");
                            form.setValue("make", "");
                            form.setValue("model", "");
                            form.setValue("year", "");
                            form.setValue("licensePlate", "");
                            form.setValue("vehicleType", "");
                          } else {
                            const v = fetchedCustomerVehicles.find(
                              (v) => `${v.make}-${v.model}-${v.licensePlate}` === key
                            );
                            if (v) {
                              setSelectedVehicleKey(key);
                              form.setValue("make", v.make);
                              form.setValue("model", v.model);
                              form.setValue("year", v.year);
                              form.setValue("licensePlate", v.licensePlate);
                              form.setValue("vehicleType", v.vehicleType);
                            }
                          }
                        }}
                        className="h-9 w-full min-w-0 rounded-md border border-red-200 bg-white px-3 pr-8 text-sm text-slate-700 focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-500 appearance-none cursor-pointer sm:w-auto sm:max-w-[22rem]"
                        style={{ backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%23dc2626' stroke-width='2'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E")`, backgroundRepeat: "no-repeat", backgroundPosition: "right 8px center", paddingRight: "28px" }}
                      >
                        {fetchedCustomerVehicles.map((v, idx) => {
                          const key = `${v.make}-${v.model}-${v.licensePlate}`;
                          return (
                            <option key={idx} value={key}>
                              {v.make} {v.model}{v.year ? ` (${v.year})` : ""} · {v.licensePlate.toUpperCase()}
                            </option>
                          );
                        })}
                      </select>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedVehicleKey("__new__");
                          form.setValue("make", "");
                          form.setValue("model", "");
                          form.setValue("year", "");
                          form.setValue("licensePlate", "");
                          form.setValue("vehicleType", "");
                        }}
                        className={`h-9 shrink-0 rounded-md border px-3 text-sm font-semibold transition-colors whitespace-nowrap ${
                          selectedVehicleKey === "__new__"
                            ? "bg-red-600 border-red-600 text-white"
                            : "border-red-300 text-red-600 bg-white hover:bg-red-50"
                        }`}
                      >
                        + New
                      </button>
                    </div>
                  )}
                </div>
              </CardHeader>
              <CardContent className="space-y-4 p-4 sm:p-6">
                {accessoryOnlyJobCard && (
                  <p className="text-xs text-slate-500">
                    Vehicle details are optional for accessory-only job cards.
                  </p>
                )}
                <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6 xl:grid-cols-5">
                  <FormField
                    control={form.control}
                    name="make"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-sm font-semibold text-slate-700">
                          Make{accessoryOnlyJobCard ? " (Optional)" : " *"}
                        </FormLabel>
                        <FormControl>
                          <VehicleNamePicker
                            value={field.value || ""}
                            options={vehicleMakeOptions}
                            placeholder="Search or type vehicle make"
                            ariaLabel="Vehicle make"
                            data-testid="input-vehicle-make"
                            invalid={Boolean(form.formState.errors.make)}
                            onChange={field.onChange}
                            onSelect={(value) => {
                              if (value !== field.value) {
                                form.setValue("model", "", { shouldDirty: true, shouldValidate: false });
                              }
                            }}
                          />
                        </FormControl>
                        {form.formState.errors.make && (
                          <p className="text-xs font-bold text-red-600 mt-1">
                            {form.formState.errors.make.message}
                          </p>
                        )}
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="model"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-sm font-semibold text-slate-700">
                          Model{accessoryOnlyJobCard ? " (Optional)" : " *"}
                        </FormLabel>
                        <FormControl>
                          <VehicleNamePicker
                            value={field.value || ""}
                            options={vehicleModelOptions}
                            placeholder={vehicleMakeValue ? "Search or type vehicle model" : "Type a model or select a make first"}
                            ariaLabel="Vehicle model"
                            data-testid="input-vehicle-model"
                            invalid={Boolean(form.formState.errors.model)}
                            onChange={field.onChange}
                          />
                        </FormControl>
                        {form.formState.errors.model && (
                          <p className="text-xs font-bold text-red-600 mt-1">
                            {form.formState.errors.model.message}
                          </p>
                        )}
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="year"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-sm font-semibold text-slate-700">Year (Optional)</FormLabel>
                        <FormControl>
                          <Input 
                            placeholder="2024 or leave blank for NA" 
                            {...field}
                            inputMode="numeric"
                            maxLength={4}
                            onChange={(e) => {
                              const value = e.target.value.replace(/\D/g, '');
                              field.onChange(value);
                            }}
                            className={`h-11 ${form.formState.errors.year ? "border-red-500 ring-1 ring-red-500 bg-red-50" : ""}`} 
                          />
                        </FormControl>
                        {form.formState.errors.year && (
                          <p className="text-xs font-bold text-red-600 mt-1">
                            {form.formState.errors.year.message}
                          </p>
                        )}
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="licensePlate"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-sm font-semibold text-slate-700">
                          License Plate{accessoryOnlyJobCard ? " (Optional)" : " *"}
                        </FormLabel>
                        <FormControl>
                          <Input 
                            placeholder="AA 00 AA 0000 / YY BH 0000 AA" 
                            {...field} 
                            onChange={(e) => {
                              let val = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
                              
                              // Check if it's Bharat Series (starts with 2 digits followed by BH)
                              const isBH = val.length >= 4 && /^\d{2}BH/.test(val);
                              
                              let formatted = "";
                              if (isBH) {
                                // YY BH 0000 AA
                                if (val.length > 0) formatted += val.substring(0, 2);
                                if (val.length > 2) formatted += " " + val.substring(2, 4);
                                if (val.length > 4) formatted += " " + val.substring(4, 8);
                                if (val.length > 8) formatted += " " + val.substring(8, 10);
                                field.onChange(formatted.trim());
                              } else {
                                // AA 00 AA 0000
                                if (val.length > 0) formatted += val.substring(0, 2);
                                if (val.length > 2) formatted += " " + val.substring(2, 4);
                                if (val.length > 4) formatted += " " + val.substring(4, 6);
                                if (val.length > 6) formatted += " " + val.substring(6, 10);
                                field.onChange(formatted.trim());
                              }
                            }}
                            maxLength={13} // Max length for YY BH 0000 AA is 13 with spaces
                            className={`h-11 ${form.formState.errors.licensePlate ? "border-red-500 ring-1 ring-red-500 bg-red-50" : ""}`} 
                          />
                        </FormControl>
                        {form.formState.errors.licensePlate && (
                          <p className="text-xs font-bold text-red-600 mt-1">
                            {form.formState.errors.licensePlate.message}
                          </p>
                        )}
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="vehicleType"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-sm font-semibold text-slate-700">
                          Vehicle Type{accessoryOnlyJobCard ? " (Optional)" : " *"}
                        </FormLabel>
                        <Select 
                          onValueChange={field.onChange} 
                          value={field.value || ""}
                        >
                          <FormControl>
                            <SelectTrigger className={`h-11 ${form.formState.errors.vehicleType ? "border-red-500 ring-1 ring-red-500 bg-red-50" : ""}`}>
                              <SelectValue placeholder="Select vehicle type" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {vehicleTypes.map((type: any) => (
                              <SelectItem key={type.id} value={type.name}>
                                {type.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        {form.formState.errors.vehicleType && (
                          <p className="text-xs font-bold text-red-600 mt-1">
                            {form.formState.errors.vehicleType.message}
                          </p>
                        )}
                      </FormItem>
                    )}
                  />
                </div>
              </CardContent>
            </Card>
              </>
            )}

            {(!isSelfKiosk || kioskStep === 2) && (
              <>
            {isSelfKiosk && (
              <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-red-100 bg-white p-1.5 shadow-sm sm:gap-2 sm:p-2">
                <button
                  type="button"
                  onClick={() => {
                    setKioskProductSection("services");
                    setServicesExpanded(true);
                  }}
                  className={`min-h-14 min-w-0 rounded-lg px-1.5 py-2.5 text-center text-[11px] font-bold leading-tight transition-colors sm:px-2 sm:py-3 sm:text-xs ${
                    kioskProductSection === "services" ? "bg-red-600 text-white" : "bg-slate-50 text-slate-600"
                  }`}
                >
                  <Settings className="mx-auto mb-1 h-4 w-4" />
                  Services
                  {serviceFields.length > 0 && <span className="ml-1">({serviceFields.length})</span>}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setKioskProductSection("ppf");
                    setPpfExpanded(true);
                  }}
                  className={`min-h-14 rounded-lg px-2 py-3 text-center text-xs font-bold transition-colors ${
                    kioskProductSection === "ppf" ? "bg-red-600 text-white" : "bg-slate-50 text-slate-600"
                  }`}
                >
                  <Shield className="mx-auto mb-1 h-4 w-4" />
                  PPF
                  {ppfFields.length > 0 && <span className="ml-1">({ppfFields.length})</span>}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setKioskProductSection("accessories");
                    setAccessoriesExpanded(true);
                  }}
                  className={`min-h-14 rounded-lg px-2 py-3 text-center text-xs font-bold transition-colors ${
                    kioskProductSection === "accessories" ? "bg-red-600 text-white" : "bg-slate-50 text-slate-600"
                  }`}
                >
                  <Package className="mx-auto mb-1 h-4 w-4" />
                  Accessories
                  {accessoryFields.length > 0 && <span className="ml-1">({accessoryFields.length})</span>}
                </button>
              </div>
            )}

            {(!isSelfKiosk || kioskProductSection === "services") && (
              <>
            {/* Service Section */}
            <Card className="border-slate-200">
              <CardHeader 
                className="cursor-pointer border-b bg-slate-50/50 px-4 py-3 transition-colors hover:bg-slate-100/50 sm:px-6 sm:py-4"
                onClick={() => setServicesExpanded(!servicesExpanded)}
                data-testid="section-services-header"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Settings className="h-5 w-5 text-red-600" />
                    <CardTitle className="text-lg font-bold">Services</CardTitle>
                    {serviceFields.length > 0 && (
                      <span className="text-sm text-muted-foreground">({serviceFields.length} added)</span>
                    )}
                  </div>
                  {servicesExpanded ? (
                    <ChevronDown className="h-5 w-5 text-slate-500" />
                  ) : (
                    <ChevronRight className="h-5 w-5 text-slate-500" />
                  )}
                </div>
              </CardHeader>
              {servicesExpanded && (
              <CardContent className="space-y-4 p-4 sm:p-6">
                {(() => {
                  const vehicleType = form.watch("vehicleType");
                  const selectedSvc = chargeableServices.find(s => s.id === selectedService);
                  const vehiclePricing = (selectedSvc?.pricingByVehicleType as any[])?.find(p => p.vehicleType === vehicleType);
                  const warrantyOptions: any[] = vehiclePricing?.warrantyOptions || [];
                  const hasWarranty = warrantyOptions.length > 0;
                  return (
                <div className="kiosk-product-grid grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
                  <div className={hasWarranty ? "md:col-span-3 space-y-1.5" : "md:col-span-4 space-y-1.5"}>
                    <label className="text-xs font-bold text-muted-foreground uppercase">Service</label>
                    <Select value={selectedService} onValueChange={(val) => {
                      setSelectedService(val);
                      setSelectedServiceWarranty("");
                      const svc = chargeableServices.find(s => s.id === val);
                      if (svc && (svc as any).hsnCode) {
                        setServiceHsn((svc as any).hsnCode);
                      } else {
                        setServiceHsn("");
                      }
                    }}>
                      <SelectTrigger className="h-11">
                        <SelectValue placeholder="Select Service" />
                      </SelectTrigger>
                      <SelectContent>
                        {chargeableServices.map(s => (
                          <SelectItem key={s.id} value={s.id!}>{s.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  {hasWarranty && (
                    <div className="md:col-span-2 space-y-1.5">
                      <label className="text-xs font-bold text-muted-foreground uppercase">Warranty</label>
                      <Select value={selectedServiceWarranty} onValueChange={setSelectedServiceWarranty}>
                        <SelectTrigger className="h-11">
                          <SelectValue placeholder="Select Warranty" />
                        </SelectTrigger>
                        <SelectContent>
                          {warrantyOptions.map((opt: any, i: number) => (
                            <SelectItem key={i} value={opt.warrantyName}>
                              {opt.warrantyName} — ₹{opt.price}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}
                  <div className="md:col-span-3 space-y-1.5">
                    <label className="text-xs font-bold text-muted-foreground uppercase">Technician (Optional)</label>
                    <Select value={selectedTechnician} onValueChange={setSelectedTechnician}>
                      <SelectTrigger className="h-11">
                        <SelectValue placeholder="Select Tech" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">None</SelectItem>
                        {technicians.filter(t => t.status === "active").map(t => (
                          <SelectItem key={t.id} value={t.id!}>{t.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className={hasWarranty ? "md:col-span-2 space-y-1.5" : "md:col-span-3 space-y-1.5"}>
                    <label className="text-xs font-bold text-muted-foreground uppercase">HSN Code</label>
                    <HsnCombobox value={serviceHsn} onChange={setServiceHsn} placeholder="HSN code (search or type)..." />
                  </div>
                  <div className="md:col-span-2">
                    <Button type="button" onClick={handleAddService} className="w-full h-11 bg-red-100 text-red-600 hover:bg-red-200 border-none font-semibold">
                      Add Service
                    </Button>
                  </div>
                </div>
                  );
                })()}
                {serviceFields.length > 0 && (
                  <div className="border rounded-md overflow-hidden">
                    <div className="bg-slate-50 p-3 text-xs font-bold uppercase text-slate-500 border-b">Selected Services</div>
                    <div className="divide-y">
                      {serviceFields.map((field, index) => (
                        <div key={field.id} className="flex items-center justify-between p-3">
                          <span className="text-sm font-medium">{(field as any).name}</span>
                          <Button variant="ghost" size="icon" type="button" onClick={() => removeService(index)} className="h-8 w-8 text-slate-400 hover:text-red-600">
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
              )}
            </Card>
              </>
            )}

            {!isSelfKiosk && (
              <Card className="border-amber-200" data-testid="section-painting-denting">
                <CardHeader
                  className="cursor-pointer border-b bg-amber-50/50 px-4 py-3 sm:px-6 sm:py-4"
                  onClick={() => setPaintingDentingExpanded(value => !value)}
                  data-testid="section-painting-denting-header"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <CardTitle className="text-lg font-bold">Painting &amp; Denting</CardTitle>
                      {paintingDentingFields.length > 0 && (
                        <span className="ml-2 text-sm font-normal text-muted-foreground">({paintingDentingFields.length} added)</span>
                      )}
                      <p className="mt-1 text-sm text-muted-foreground">Select panels from the dropdown. Standard work is ₹3,500 per panel; touch-ups use a custom price.</p>
                    </div>
                    {paintingDentingExpanded ? <ChevronDown className="h-5 w-5 text-slate-500" /> : <ChevronRight className="h-5 w-5 text-slate-500" />}
                  </div>
                </CardHeader>
                {paintingDentingExpanded && <CardContent className="space-y-4 p-4 sm:p-6">
                  <div className="space-y-3 rounded-md border bg-white p-3">
                    <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
                      <input
                        type="checkbox"
                        checked={wholeCarTouchupIndex !== -1}
                        onChange={event => setWholeCarTouchup(event.target.checked)}
                        aria-label="Add whole-car touch-up"
                      />
                      Whole-car touch-up
                    </label>
                    {wholeCarTouchupIndex !== -1 && (
                      <div className="max-w-sm space-y-1.5">
                        <label className="text-xs font-bold uppercase text-muted-foreground" htmlFor="whole-car-touchup-price">
                          Whole-car Touch-up Price (₹)
                        </label>
                        <Input
                          id="whole-car-touchup-price"
                          type="text"
                          inputMode="decimal"
                          placeholder="Enter custom price"
                          value={paintingDentingValues[wholeCarTouchupIndex]?.price || ""}
                          onChange={event => {
                            const value = event.target.value.replace(/[^0-9.]/g, "");
                            form.setValue(`paintingDenting.${wholeCarTouchupIndex}.price`, parseFloat(value) || 0, {
                              shouldDirty: true,
                              shouldValidate: true,
                            });
                          }}
                        />
                      </div>
                    )}
                  </div>
                  <details className="rounded-md border bg-white">
                    <summary className="cursor-pointer list-none px-3 py-3 text-sm font-medium">
                      Choose panels to add{selectedPaintingPanels.length ? ` (${selectedPaintingPanels.length} selected)` : ""}
                    </summary>
                    <div className="grid grid-cols-2 gap-2 border-t p-3 sm:grid-cols-3 lg:grid-cols-4">
                      {paintingPanelOptions.map(panel => {
                        const alreadyAdded = paintingDentingFields.some(item => item.panel.trim().toLowerCase() === panel.trim().toLowerCase());
                        return <label key={panel} className={`flex items-center gap-2 rounded-md border p-2 text-sm ${alreadyAdded ? "opacity-50" : "cursor-pointer"}`}>
                          <input type="checkbox" disabled={alreadyAdded} checked={selectedPaintingPanels.includes(panel)}
                            onChange={event => setSelectedPaintingPanels(current => event.target.checked ? [...current, panel] : current.filter(value => value !== panel))} />
                          {panel}
                        </label>;
                      })}
                    </div>
                    <div className="flex flex-col gap-2 border-t p-3 sm:flex-row">
                      <Input
                        value={customPaintingPanelName}
                        onChange={event => setCustomPaintingPanelName(event.target.value)}
                        placeholder="New panel name (e.g. Door pillar)"
                        maxLength={80}
                        aria-label="New custom panel name"
                      />
                      <Button type="button" variant="outline" disabled={!customPaintingPanelName.trim()} onClick={addCustomPaintingPanel}>
                        Add new panel
                      </Button>
                    </div>
                    <div className="border-t p-3">
                      <Button type="button" variant="outline" disabled={!selectedPaintingPanels.length} onClick={addPaintingPanels}>
                        Add selected panels
                      </Button>
                    </div>
                  </details>
                  {paintingDentingFields.length > 0 && <div className="divide-y rounded-md border">
                    {paintingDentingFields.map((field, index) => {
                      const item = paintingDentingValues[index] || field;
                      if (index === wholeCarTouchupIndex) return null;
                      return <div key={field.id} className="grid grid-cols-1 items-center gap-3 p-3 sm:grid-cols-[1fr_2fr_auto]">
                      <span className="font-medium">{item.panel}</span>
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <label className="text-xs font-bold uppercase text-muted-foreground">
                            {item.workType === "Touch-up" ? "Touch-up Price (₹)" : "Panel Price"}
                          </label>
                          <button type="button" onClick={() => {
                            const touchup = item.workType !== "Touch-up";
                            updatePaintingDenting(index, {
                              ...form.getValues(`paintingDenting.${index}`),
                              workType: touchup ? "Touch-up" : "Painting & Denting",
                              price: touchup ? 0 : 3500,
                            });
                          }} className={`rounded-full px-2 py-0.5 text-xs font-semibold transition-colors ${
                            item.workType === "Touch-up" ? "bg-orange-100 text-orange-700 hover:bg-orange-200" : "bg-slate-100 text-slate-500 hover:bg-slate-200"
                          }`}>
                            {item.workType === "Touch-up" ? "✓ Touch-up" : "Touch-up?"}
                          </button>
                        </div>
                        {item.workType === "Touch-up" ? (
                          <Input type="text" inputMode="decimal"
                            aria-label={`Touch-up price for ${item.panel}`}
                            placeholder="Enter custom price"
                            value={item.price || ""}
                            onChange={event => {
                              const value = event.target.value.replace(/[^0-9.]/g, "");
                              form.setValue(`paintingDenting.${index}.price`, parseFloat(value) || 0, {
                                shouldDirty: true,
                                shouldValidate: true,
                              });
                            }} />
                        ) : <div className="flex h-10 items-center rounded-md border bg-slate-50 px-3 text-sm font-semibold">₹3,500</div>}
                      </div>
                      <Button type="button" variant="ghost" size="icon" aria-label={`Remove ${item.panel}`}
                        onClick={() => removePaintingDenting(index)}><Trash2 className="h-4 w-4 text-red-600" /></Button>
                    </div>;
                    })}
                    <div className="p-3 text-right text-sm font-bold">
                      Painting &amp; Denting total: ₹{paintingDentingValues.reduce((sum, item) => sum + Number(item.price || 0), 0).toLocaleString("en-IN")}
                    </div>
                  </div>}
                </CardContent>}
              </Card>
            )}

            {(!isSelfKiosk || kioskProductSection === "ppf") && (
              <>
            {/* PPF Section */}
            <Card className="border-slate-200">
              <CardHeader 
                className="cursor-pointer border-b bg-slate-50/50 px-4 py-3 transition-colors hover:bg-slate-100/50 sm:px-6 sm:py-4"
                onClick={() => setPpfExpanded(!ppfExpanded)}
                data-testid="section-ppf-header"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Shield className="h-5 w-5 text-red-600" />
                    <CardTitle className="text-lg font-bold">PPF (Paint Protection Film)</CardTitle>
                    {ppfFields.length > 0 && (
                      <span className="text-sm text-muted-foreground">({ppfFields.length} added)</span>
                    )}
                  </div>
                  {ppfExpanded ? (
                    <ChevronDown className="h-5 w-5 text-slate-500" />
                  ) : (
                    <ChevronRight className="h-5 w-5 text-slate-500" />
                  )}
                </div>
              </CardHeader>
              {ppfExpanded && (
              <CardContent className="space-y-4 p-4 sm:p-6">
                {hasUnassignedLegacyPpfRolls && (
                  <div role="alert" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
                    This older quotation did not save a matching roll ID for every PPF item. Before converting it, remove and add back any flagged PPF item with the correct roll selected. This prevents stock being deducted from the wrong roll.
                  </div>
                )}
                <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3">
                  <input
                    type="checkbox"
                    checked={freePpfWearAndTear}
                    onChange={event => {
                      const checked = event.target.checked;
                      setFreePpfWearAndTear(checked);
                      form.setValue("ppfs", form.getValues("ppfs").map((ppf: any) => ({
                        ...ppf,
                        standardPrice: checked ? Number(ppf.standardPrice ?? ppf.price ?? 0) : ppf.standardPrice,
                        price: checked
                          ? 0
                          : Number(ppf.customTotalPrice ?? ppf.standardPrice ?? ppf.price ?? 0),
                        wearAndTearFree: checked,
                      })), { shouldDirty: true });
                    }}
                    className="mt-1 h-4 w-4 rounded border-amber-400 text-amber-600 focus:ring-amber-500"
                  />
                  <span>
                    <span className="block text-sm font-semibold text-amber-950">Free PPF wear-and-tear service</span>
                    <span className="block text-xs text-amber-800">All PPF added to this job card will be free. Roll usage and stock deduction still apply.</span>
                  </span>
                </label>
                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
                  <div className="md:col-span-5 space-y-1.5">
                    <label className="text-xs font-bold text-muted-foreground uppercase">
                      PPF Technician <span className="text-destructive">*</span>
                    </label>
                    <Select value={ppfTechnicianId} onValueChange={handlePpfTechnicianChange}>
                      <SelectTrigger data-testid="select-ppf-technician" className="h-11">
                        <SelectValue placeholder="Select PPF technician" />
                      </SelectTrigger>
                      <SelectContent>
                        {technicians
                          .filter((technician) =>
                            technician.status === "active" || String(technician.id) === ppfTechnicianId,
                          )
                          .map((technician) => (
                            <SelectItem key={technician.id} value={String(technician.id)}>
                              {technician.name}
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <p className="md:col-span-7 pb-2 text-xs text-muted-foreground">
                    This technician is credited once for this vehicle’s completed PPF job and applies to all PPF items on this job card.
                  </p>
                </div>
                <div className="kiosk-product-grid grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
                  <div className="md:col-span-3 space-y-1.5">
                    <label className="text-xs font-bold text-muted-foreground uppercase">PPF</label>
                    <Select value={selectedPPF} onValueChange={setSelectedPPF}>
                      <SelectTrigger className="h-11">
                        <SelectValue placeholder="Select PPF" />
                      </SelectTrigger>
                      <SelectContent>
                        {ppfMasters.map(p => (
                          <SelectItem key={p.id} value={p.id!}>{p.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="md:col-span-3 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-muted-foreground uppercase">
                        {ppfTouchupMode ? "Touchup Price (₹)" : "Warranty"}
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setPpfTouchupMode(!ppfTouchupMode);
                          setSelectedWarranty("");
                          setPpfTouchupPrice(0);
                        }}
                        className={`text-xs font-semibold px-2 py-0.5 rounded-full transition-colors ${ppfTouchupMode ? "bg-orange-100 text-orange-700 hover:bg-orange-200" : "bg-slate-100 text-slate-500 hover:bg-slate-200"}`}
                      >
                        {ppfTouchupMode ? "✓ Touchup" : "Touchup?"}
                      </button>
                    </div>
                    {ppfTouchupMode ? (
                      <Input
                        type="text"
                        inputMode="decimal"
                        value={ppfTouchupPrice || ""}
                        onChange={(e) => {
                          const value = e.target.value.replace(/[^0-9.]/g, '');
                          setPpfTouchupPrice(parseFloat(value) || 0);
                        }}
                        placeholder="Enter custom price"
                        className="h-11"
                        disabled={!selectedPPF}
                      />
                    ) : (
                      <Select value={selectedWarranty} onValueChange={setSelectedWarranty} disabled={!selectedPPF || !form.watch("vehicleType")}>
                        <SelectTrigger className="h-11">
                          <SelectValue placeholder="Select Warranty" />
                        </SelectTrigger>
                        <SelectContent>
                          {currentPPF?.pricingByVehicleType
                            ?.find(v => v.vehicleType === form.watch("vehicleType"))
                            ?.options.map(o => (
                              <SelectItem key={o.warrantyName} value={o.warrantyName}>{o.warrantyName}</SelectItem>
                            ))}
                        </SelectContent>
                      </Select>
                    )}
                  </div>
                  <div className="md:col-span-2 space-y-1.5">
                    <label className="text-xs font-bold text-muted-foreground uppercase">Select Roll</label>
                    <RollCombobox
                      disabled={!selectedPPF}
                      value={selectedPPFRoll}
                      onChange={setSelectedPPFRoll}
                      rolls={(currentPPF?.rolls ?? [])
                        .filter((roll: any) => (roll.stock || 0) > 10)
                        .map((roll: any) => {
                          const used = form.watch("ppfs")
                            .filter((p: any) => p.ppfId === selectedPPF)
                            .reduce((sum: number, p: any) => {
                              const rollNameEscaped = roll.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                              const regex = new RegExp(`Quantity: (\\d+(?:\\.\\d+)?)sqft \\(from ${rollNameEscaped}\\)`);
                              const match = p.name.match(regex);
                              return sum + (match ? parseFloat(match[1]) : 0);
                            }, 0);
                          return {
                            id: getPpfRollId(roll),
                            name: roll.name as string,
                            availableStock: Math.max(0, (roll.stock || 0) - used),
                          };
                        })
                        .filter((roll: any) => roll.id)}
                    />
                  </div>
                  <div className="md:col-span-2 space-y-1.5">
                    <label className="text-xs font-bold text-muted-foreground uppercase">Sqft Used</label>
                    <Input 
                      type="text" 
                      inputMode="decimal"
                      value={rollQty || ""} 
                      onChange={(e) => {
                        const value = e.target.value.replace(/[^0-9.]/g, '');
                        setRollQty(parseFloat(value) || 0);
                      }}
                      placeholder="0"
                      className="h-11"
                      disabled={!selectedPPF}
                    />
                  </div>
                  <div className="md:col-span-2">
                    <Button type="button" onClick={handleAddPPF} className="w-full h-11 bg-red-100 text-red-600 hover:bg-red-200 border-none font-semibold">
                      Add PPF
                    </Button>
                  </div>
                </div>

                {isAddingAdditionalPpf && !ppfTouchupMode && !freePpfWearAndTear && (
                  <div className="mt-3 grid grid-cols-1 md:grid-cols-12 gap-3 items-end rounded-md border border-blue-100 bg-blue-50/50 p-3">
                    <div className="md:col-span-5 space-y-1.5">
                      <label className="text-xs font-bold text-muted-foreground uppercase">
                        Total charge for this additional PPF (₹)
                      </label>
                      <Input
                        type="text"
                        inputMode="decimal"
                        value={additionalPpfTotal}
                        onChange={(event) => {
                          const value = event.target.value.replace(/[^0-9.]/g, "");
                          setAdditionalPpfTotal(value);
                        }}
                        placeholder="Enter custom total"
                        className="h-11 bg-white"
                        data-testid="input-additional-ppf-total"
                      />
                    </div>
                    <p className="md:col-span-7 text-xs text-slate-600 pb-1">
                      This is the full charge for this PPF item. The selected sqft still controls roll stock usage.
                    </p>
                  </div>
                )}

                <div className="kiosk-product-grid grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
                  <div className="md:col-span-5 space-y-1.5">
                    <label className="text-xs font-bold text-muted-foreground uppercase">HSN Code</label>
                    <HsnCombobox value={ppfHsn} onChange={setPpfHsn} placeholder="HSN code (search or type)..." />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-muted-foreground uppercase">Available Stock (sqft)</label>
                    <div className="h-11 flex items-center px-3 border rounded-md bg-slate-50 font-medium text-slate-700">
                      {selectedPPF ? (() => {
                        const totalStock = currentPPF?.rolls
                          ?.filter((r: any) => (r.stock || 0) > 10)
                          .reduce((acc: number, r: any) => acc + (r.stock || 0), 0) || 0;
                        const usedInCurrentJob = ppfFields.reduce((acc, field: any) => {
                          const isSamePPF = field.ppfId === selectedPPF;
                          if (!isSamePPF) return acc;
                          
                          // Sum all quantities from the description
                          const matches = field.name.match(/Quantity: (\d+(?:\.\d+)?)sqft/g);
                          if (matches) {
                            return acc + matches.reduce((sum: number, m: string) => {
                              const q = m.match(/Quantity: (\d+(?:\.\d+)?)sqft/);
                              return sum + (q ? parseFloat(q[1]) : 0);
                            }, 0);
                          }
                          return acc + (field.rollUsed || 0);
                        }, 0);
                        return `${totalStock - usedInCurrentJob} sqft`;
                      })() : "Select PPF"}
                    </div>
                  </div>
                </div>
                {ppfFields.length > 0 && (
                  <div className="border rounded-md overflow-hidden">
                    <div className="bg-slate-50 p-3 text-xs font-bold uppercase text-slate-500 border-b">Selected PPF</div>
                      {ppfFields.map((field, index) => (
                        <div key={field.id} className="flex items-center justify-between p-3">
                          <div className="flex flex-col">
                            {field.name.split('\n').map((line: string, i: number) => (
                              <span key={i} className={i === 0 ? "text-sm font-medium" : "text-xs text-slate-500"}>
                                {line}
                              </span>
                            ))}
                            {field.customTotalPrice !== undefined && (
                              <span className="mt-1 text-xs font-medium text-blue-700">
                                Custom total: ₹{Number(field.customTotalPrice).toLocaleString("en-IN")}
                              </span>
                            )}
                            {field.legacyRollSelectionRequired && (
                              <span className="mt-1 text-xs font-medium text-amber-700">
                                Roll needs selection — remove and re-add this PPF before converting.
                              </span>
                            )}
                          </div>
                          <Button variant="ghost" size="icon" type="button" onClick={() => removePPF(index)} className="h-8 w-8 text-slate-400 hover:text-red-600">
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      ))}
                  </div>
                )}
              </CardContent>
              )}
            </Card>
              </>
            )}

            <div className={`flex flex-col ${isSelfKiosk ? "gap-4 sm:gap-6" : "gap-6"}`}>
            {(!isSelfKiosk || kioskProductSection === "accessories") && (
              <>
            {/* Accessories Section */}
            <Card className={`border-slate-200 ${isSelfKiosk ? "order-2" : ""}`}>
              <CardHeader 
                className="border-b bg-slate-50/50 py-4 px-6 cursor-pointer hover:bg-slate-100/50 transition-colors"
                onClick={() => setAccessoriesExpanded(!accessoriesExpanded)}
                data-testid="section-accessories-header"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Package className="h-5 w-5 text-red-600" />
                    <CardTitle className="text-lg font-bold">Accessories</CardTitle>
                    {accessoryFields.length > 0 && (
                      <span className="text-sm text-muted-foreground">({accessoryFields.length} added)</span>
                    )}
                  </div>
                  {accessoriesExpanded ? (
                    <ChevronDown className="h-5 w-5 text-slate-500" />
                  ) : (
                    <ChevronRight className="h-5 w-5 text-slate-500" />
                  )}
                </div>
              </CardHeader>
              {accessoriesExpanded && (
              <CardContent className="p-6 space-y-4">
                <div className="kiosk-product-grid grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
                  <div className="md:col-span-3 space-y-1.5">
                    <label className="text-xs font-bold text-muted-foreground uppercase">Accessory Category</label>
                    <Select 
                      value={selectedAccessoryCategory} 
                      onValueChange={(val) => {
                        setSelectedAccessoryCategory(val);
                        setSelectedAccessory("");
                        setAccessorySearch("");
                      }}
                    >
                      <SelectTrigger className="h-11">
                        <SelectValue placeholder="Select Category" />
                      </SelectTrigger>
                      <SelectContent>
                        <div className="p-2 border-b sticky top-0 bg-white z-10" onClick={(e) => e.stopPropagation()}>
                          <div className="relative mb-2">
                            <input
                              className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm transition-colors file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
                              placeholder="Search select category..."
                              value={categorySearch}
                              onChange={(e) => setCategorySearch(e.target.value)}
                              onKeyDown={(e) => e.stopPropagation()}
                            />
                          </div>
                          <Button 
                            variant="ghost" 
                            className="w-full justify-start font-bold text-red-600 h-8 px-2 hover:text-red-700 hover:bg-red-50"
                            onClick={(e) => {
                              e.stopPropagation();
                              setNewAccessoryData(prev => ({ ...prev, category: categorySearch || "" }));
                              setShowAddAccessoryDialog(true);
                            }}
                          >
                            + Add New Category
                          </Button>
                        </div>
                        <div className="max-h-[200px] overflow-y-auto">
                          {filteredCategories.map(cat => (
                            <SelectItem key={cat} value={cat}>{cat}</SelectItem>
                          ))}
                        </div>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="md:col-span-3 space-y-1.5">
                    <label className="text-xs font-bold text-muted-foreground uppercase">Accessory Name</label>
                    <Select 
                      value={selectedAccessory} 
                      onValueChange={(val) => { setSelectedAccessory(val); setAccessoryWindowType(""); }} 
                      disabled={!selectedAccessoryCategory}
                    >
                      <SelectTrigger className="h-11">
                        <SelectValue placeholder="Select Accessory" />
                      </SelectTrigger>
                      <SelectContent>
                        <div className="p-2 border-b sticky top-0 bg-white z-10" onClick={(e) => e.stopPropagation()}>
                          <div className="relative mb-2">
                            <input
                              className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm transition-colors file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
                              placeholder="Search accessory..."
                              value={accessorySearch}
                              onChange={(e) => setAccessorySearch(e.target.value)}
                              onKeyDown={(e) => e.stopPropagation()}
                            />
                          </div>
                          {accessorySearch.trim() && (
                            <div className="space-y-2 p-2 bg-slate-50 rounded-md border border-slate-200">
                              <p className="text-[10px] font-bold text-muted-foreground uppercase">Add New Accessory</p>
                              <div className="flex gap-2">
                                <Input 
                                  type="number" 
                                  placeholder="Price" 
                                  value={newAccessoryPrice}
                                  onChange={(e) => setNewAccessoryPrice(e.target.value)}
                                  className="h-8 text-xs"
                                  onKeyDown={(e) => e.stopPropagation()}
                                />
                                <Button 
                                  size="sm"
                                  className="h-8 bg-red-600 text-white text-xs px-2 whitespace-nowrap"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (accessorySearch.trim()) {
                                      createAccessoryMutation.mutate({
                                        category: selectedAccessoryCategory,
                                        name: accessorySearch.trim(),
                                        price: Number(newAccessoryPrice || 0),
                                        quantity: 100
                                      });
                                      setNewAccessoryPrice("");
                                      setAccessorySearch("");
                                    }
                                  }}
                                >
                                  Save
                                </Button>
                              </div>
                            </div>
                          )}
                        </div>
                        <div className="max-h-[200px] overflow-y-auto">
                          {filteredAccessories.map(a => (
                            <SelectItem key={a.id} value={a.id!}>
                              {a.name} ({isSunfilmCategory(a.category) && a.sunfilmOptions?.length
                                ? `${a.sunfilmOptions.length} priced sections`
                                : `₹${a.price}`})
                            </SelectItem>
                          ))}
                        </div>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="md:col-span-2 space-y-1.5">
                    <label className="text-xs font-bold text-muted-foreground uppercase">Quantity</label>
                    <Input 
                      type="number" 
                      value={accessoryQty} 
                      onChange={(e) => setAccessoryQty(parseInt(e.target.value) || 1)}
                      min="1"
                      className="h-11"
                    />
                  </div>
                  <div className="md:col-span-2 space-y-1.5">
                    <label className="text-xs font-bold text-muted-foreground uppercase">Price</label>
                    <div className="h-11 flex items-center px-3 border rounded-md bg-slate-50 font-medium text-slate-700">
                      ₹{selectedAccessory ? (() => {
                        const a = accessories.find(acc => acc.id === selectedAccessory);
                        return a ? getSelectedAccessoryUnitPrice(a) * accessoryQty : 0;
                      })() : 0}
                    </div>
                  </div>
                  <div className="md:col-span-2">
                    <Button type="button" onClick={handleAddAccessory} className="w-full h-11 bg-red-100 text-red-600 hover:bg-red-200 border-none font-semibold">
                      Add Item
                    </Button>
                  </div>
                </div>
                {/* Window type selector for dual pricing accessories */}
                {(() => {
                  const a = selectedAccessory ? accessories.find(acc => acc.id === selectedAccessory) : null;
                  if (!a || !a.hasDualPricing || (isSunfilmCategory(a.category) && a.sunfilmOptions?.length)) return null;
                  return (
                    <div className="flex items-center gap-4 p-3 bg-amber-50 border border-amber-200 rounded-lg">
                      <span className="text-xs font-bold text-amber-700 uppercase whitespace-nowrap">Window Type *</span>
                      <div className="flex gap-2 flex-wrap">
                        <button
                          type="button"
                          onClick={() => setAccessoryWindowType("4window")}
                          className={`px-4 py-1.5 rounded-md text-sm font-semibold border transition-colors ${accessoryWindowType === "4window" ? "bg-red-600 text-white border-red-600" : "bg-white text-slate-700 border-slate-300 hover:border-red-400"}`}
                        >
                          4 Window — ₹{(a.price4Window || 0).toLocaleString("en-IN")}
                        </button>
                        <button
                          type="button"
                          onClick={() => setAccessoryWindowType("6window")}
                          className={`px-4 py-1.5 rounded-md text-sm font-semibold border transition-colors ${accessoryWindowType === "6window" ? "bg-red-600 text-white border-red-600" : "bg-white text-slate-700 border-slate-300 hover:border-red-400"}`}
                        >
                          6 Window — ₹{(a.price6Window || 0).toLocaleString("en-IN")}
                        </button>
                      </div>
                    </div>
                  );
                })()}
                {selectedAccessoryHasSectionPricing && selectedAccessoryMaster && (
                  <div className="space-y-3 rounded-lg border border-amber-200 bg-amber-50/70 p-3">
                    <div>
                      <p className="text-sm font-semibold text-slate-800">Choose Sunfilm sections</p>
                      <p className="mt-1 text-xs text-slate-600">
                        Select one or more areas. Their saved prices are added together; Front, Back, and All cannot overlap with covered areas.
                      </p>
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                      {(selectedAccessoryMaster.sunfilmOptions || []).map((option) => {
                        const isSelected = selectedSunfilmSectionIds.includes(option.id);
                        const selectedOptions = (selectedAccessoryMaster.sunfilmOptions || []).filter((item) =>
                          selectedSunfilmSectionIds.includes(item.id),
                        );
                        const conflicts = !isSelected && sunfilmSectionsConflict(selectedOptions, option);
                        return (
                          <button
                            key={option.id}
                            type="button"
                            aria-pressed={isSelected}
                            disabled={conflicts}
                            onClick={() => {
                              setSelectedSunfilmSectionIds((current) => isSelected
                                ? current.filter((id) => id !== option.id)
                                : [...current, option.id],
                              );
                            }}
                            className={`min-h-12 rounded-md border px-3 py-2 text-left transition-colors ${
                              isSelected
                                ? "border-red-600 bg-red-600 text-white"
                                : conflicts
                                  ? "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400"
                                  : "border-slate-300 bg-white text-slate-700 hover:border-red-400"
                            }`}
                          >
                            <span className="block text-sm font-semibold">{option.name}</span>
                            <span className={`mt-0.5 block text-xs ${isSelected ? "text-red-100" : ""}`}>
                              ₹{Number(option.price || 0).toLocaleString("en-IN")}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-amber-200 pt-2 text-sm">
                      <span className="text-slate-600">
                        {selectedSunfilmSectionIds.length} section{selectedSunfilmSectionIds.length === 1 ? "" : "s"} selected
                      </span>
                      <span className="font-bold text-slate-900">
                        Selected section total: ₹{sunfilmSectionsTotal(
                          (selectedAccessoryMaster.sunfilmOptions || []).filter((option) =>
                            selectedSunfilmSectionIds.includes(option.id),
                          ),
                        ).toLocaleString("en-IN")}
                      </span>
                    </div>
                  </div>
                )}
                {isAddingAdditionalSunfilm && (
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
                    <div className="md:col-span-5 space-y-1.5">
                      <label className="text-xs font-bold text-muted-foreground uppercase" htmlFor="additional-sunfilm-total">
                        Custom total for this additional Sunfilm (₹)
                      </label>
                      <Input
                        id="additional-sunfilm-total"
                        data-testid="input-additional-sunfilm-total"
                        type="number"
                        min="0"
                        step="1"
                        value={additionalSunfilmTotal}
                        onChange={(event) => setAdditionalSunfilmTotal(event.target.value)}
                        placeholder="Enter total charge"
                      />
                      <p className="text-xs text-muted-foreground">
                        The first Sunfilm uses its selected price. This total overrides the next selection’s price; quantity still controls stock.
                      </p>
                    </div>
                  </div>
                )}
                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
                  <div className="md:col-span-5 space-y-1.5">
                    <label className="text-xs font-bold text-muted-foreground uppercase">HSN Code</label>
                    <HsnCombobox value={accessoryHsn} onChange={setAccessoryHsn} placeholder="HSN code (search or type)..." />
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-muted-foreground uppercase">Available Amount</label>
                    <div className="h-11 flex items-center px-3 border rounded-md bg-slate-50 font-medium text-slate-700">
                      {selectedAccessory ? (() => {
                        const accessory = accessories.find(a => a.id === selectedAccessory);
                        const originalQty = (jobToEdit?.accessories || []).reduce((sum: number, acc: any) => {
                          const accessoryId = String(acc.accessoryId || acc.id || acc._id || "");
                          return accessoryId === String(selectedAccessory)
                            ? sum + (Number(acc.quantity) || 0)
                            : sum;
                        }, 0);
                        const usedInCurrentJob = accessoryFields.reduce((sum, field: any) => {
                          if (field.accessoryId === selectedAccessory) {
                            return sum + (Number(field.quantity) || 0);
                          }
                          return sum;
                        }, 0);
                         const available = Math.max(
                           0,
                           (accessory?.quantity || 0) + originalQty - usedInCurrentJob,
                         );
                         const buffer = Number(accessory?.buffer || 0);
                         return buffer > 0
                           ? `${available} units · ${buffer} buffered`
                           : `${available} units`;
                      })() : "Select Accessory"}
                    </div>
                  </div>
                </div>
            {accessoryFields.length > 0 && (
              <div className="border rounded-md overflow-hidden">
                <div className="bg-slate-50 p-3 text-xs font-bold uppercase text-slate-500 border-b">Selected Accessories</div>
                <div className="divide-y">
                  {accessoryFields.map((field, index) => (
                    <div key={field.id} className="flex items-center justify-between p-3">
                      <div className="flex flex-col">
                        <span className="text-sm font-medium">{(field as any).name}</span>
                        <span className="text-xs text-muted-foreground">Quantity: {(field as any).quantity || 1}</span>
                        {(field as any).customTotalPrice !== undefined && (
                          <span className="mt-1 text-xs font-medium text-blue-700">
                            Custom total: ₹{Number((field as any).customTotalPrice).toLocaleString("en-IN")}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <Button variant="ghost" size="icon" type="button" onClick={() => removeAccessory(index)} className="h-8 w-8 text-slate-400 hover:text-red-600">
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
              </CardContent>
              )}
            </Card>
              </>
            )}
            <Card className={`border-emerald-200 ${isSelfKiosk ? "order-1" : ""}`} data-testid="section-complimentary">
              <CardHeader className="border-b bg-emerald-50/50 py-4 px-6">
                <div className="flex items-center gap-2">
                  <Gift className="h-5 w-5 text-emerald-700" />
                  <CardTitle className="text-lg font-bold">Complimentary</CardTitle>
                  {selectedComplimentaryItems.length > 0 && (
                    <span className="text-sm text-emerald-700">
                      ({selectedComplimentaryItems.length} selected)
                    </span>
                  )}
                </div>
              </CardHeader>
              <CardContent className="p-6 space-y-3">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                  <div className="flex-1 space-y-1.5">
                    <label className="text-xs font-bold text-muted-foreground uppercase">Add complimentary items</label>
                    <Popover open={isComplimentaryPickerOpen} onOpenChange={setIsComplimentaryPickerOpen}>
                      <PopoverTrigger asChild>
                        <Button
                          type="button"
                          variant="outline"
                          className="h-11 w-full justify-between font-normal"
                          data-testid="select-complimentary-item"
                          aria-label="Choose complimentary items"
                        >
                          <span>
                            {complimentarySelection.length > 0
                              ? `${complimentarySelection.length} item${complimentarySelection.length === 1 ? "" : "s"} selected`
                              : "Choose complimentary items"}
                          </span>
                          <ChevronDown className="h-4 w-4 text-muted-foreground" />
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] p-0">
                        <div className="max-h-64 overflow-y-auto p-2">
                          {complimentaryServices.length > 0 ? (
                            complimentaryServices.map((item) => {
                              const itemId = String(item.id);
                              const alreadyAdded = selectedComplimentaryIds.has(itemId);
                              const checked = alreadyAdded || complimentarySelection.includes(itemId);
                              return (
                                <label
                                  key={itemId}
                                  className={`flex cursor-pointer items-center gap-3 rounded-md px-3 py-2 text-sm hover:bg-emerald-50 ${
                                    alreadyAdded ? "cursor-not-allowed opacity-60" : ""
                                  }`}
                                >
                                  <Checkbox
                                    checked={checked}
                                    disabled={alreadyAdded}
                                    onCheckedChange={(value) => {
                                      setComplimentarySelection((current) =>
                                        value
                                          ? current.includes(itemId) ? current : [...current, itemId]
                                          : current.filter((selectedId) => selectedId !== itemId),
                                      );
                                    }}
                                    aria-label={`Select ${item.name}`}
                                  />
                                  <span className="flex-1">{item.name}</span>
                                  {alreadyAdded && (
                                    <span className="text-xs text-muted-foreground">Already added</span>
                                  )}
                                </label>
                              );
                            })
                          ) : (
                            <p className="px-3 py-4 text-sm text-muted-foreground">
                              No complimentary items in Masters.
                            </p>
                          )}
                        </div>
                        <div className="flex items-center justify-between gap-2 border-t p-2">
                          <span className="px-1 text-xs text-muted-foreground">
                            {complimentarySelection.length} selected
                          </span>
                          <Button
                            type="button"
                            size="sm"
                            className="bg-emerald-600 text-white hover:bg-emerald-700"
                            disabled={complimentarySelection.length === 0}
                            onClick={() => {
                              const currentItems = form.getValues("complimentaryItems") || [];
                              const currentIds = new Set(currentItems.map((item) => String(item.id)));
                              const itemsToAdd = complimentaryServices
                                .filter((item) =>
                                  item.id &&
                                  complimentarySelection.includes(String(item.id)) &&
                                  !currentIds.has(String(item.id)),
                                )
                                .map((item) => ({ id: item.id!, name: item.name }));
                              form.setValue(
                                "complimentaryItems",
                                [...currentItems, ...itemsToAdd],
                                { shouldDirty: true, shouldValidate: true },
                              );
                              setComplimentarySelection([]);
                              setIsComplimentaryPickerOpen(false);
                            }}
                          >
                            Add selected
                          </Button>
                        </div>
                      </PopoverContent>
                    </Popover>
                  </div>
                  {selectedComplimentaryItems.length > 0 && (
                    <Button
                      type="button"
                      variant="outline"
                      className="h-11"
                      onClick={() => form.setValue("complimentaryItems", [], { shouldDirty: true, shouldValidate: true })}
                    >
                      Clear all
                    </Button>
                  )}
                </div>
                {selectedComplimentaryItems.length > 0 ? (
                  <div className="space-y-2">
                    {selectedComplimentaryItems.map((item, index) => (
                      <div
                        key={`${item.id}-${index}`}
                        className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50/40 px-4 py-3"
                        data-testid={`selected-complimentary-${item.id}`}
                      >
                        <div>
                          <p className="font-medium text-slate-900">{item.name}</p>
                          <p className="text-xs font-semibold text-emerald-700">Complimentary — FREE</p>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Remove ${item.name}`}
                          data-testid={`remove-complimentary-${item.id}`}
                          onClick={() => {
                            const currentItems = form.getValues("complimentaryItems") || [];
                            form.setValue(
                              "complimentaryItems",
                              currentItems.filter((_, currentIndex) => currentIndex !== index),
                              { shouldDirty: true, shouldValidate: true },
                            );
                          }}
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">No complimentary items selected.</p>
                )}
                <p className="text-xs text-emerald-800">
                  Selected items will be saved on the job card and shown on the assigned invoice as free. They do not change the bill total.
                </p>
              </CardContent>
            </Card>
            </div>
              </>
            )}

            {(!isSelfKiosk || kioskStep === 3) && (
              <>
            {/* Charges and Notes Section */}
            <Card className="border-slate-200">
              <CardContent className="space-y-6 p-4 sm:p-6">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
                  <FormField
                    control={form.control}
                    name="laborCharge"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-sm font-semibold text-slate-700">Labor Charge (₹)</FormLabel>
                        <FormControl>
                          <Input 
                            type="text" 
                            inputMode="numeric"
                            pattern="[0-9]*"
                            value={field.value} 
                            onChange={e => {
                              const val = e.target.value.replace(/\D/g, "");
                              field.onChange(val === "" ? 0 : parseInt(val));
                            }} 
                            placeholder="0"
                            className="h-11 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none" 
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="discount"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-sm font-semibold text-slate-700">Discount (₹)</FormLabel>
                        <FormControl>
                          <Input 
                            type="text" 
                            inputMode="numeric"
                            pattern="[0-9]*"
                            value={field.value} 
                            onChange={e => {
                              const val = e.target.value.replace(/\D/g, "");
                              field.onChange(val === "" ? 0 : parseInt(val));
                            }} 
                            placeholder="0"
                            className="h-11 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none" 
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="gst"
                    render={({ field }) => (
                      <FormItem>
                        <div className="flex items-center justify-between gap-2">
                          <FormLabel className="text-sm font-semibold text-slate-700">GST (%)</FormLabel>
                          <div className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5">
                            {(["exclusive", "inclusive"] as const).map((mode) => (
                              <button
                                key={mode}
                                type="button"
                                onClick={() => form.setValue("gstMode", mode, { shouldDirty: true })}
                                className={`rounded px-2 py-1 text-[10px] font-semibold transition-colors ${
                                  form.watch("gstMode") === mode
                                    ? "bg-white text-red-600 shadow-sm"
                                    : "text-slate-500 hover:text-slate-700"
                                }`}
                              >
                                {mode === "exclusive" ? "Excluding GST" : "Including GST"}
                              </button>
                            ))}
                          </div>
                        </div>
                        <FormControl>
                          <Input 
                            type="text" 
                            inputMode="numeric"
                            pattern="[0-9]*"
                            value={field.value} 
                            onChange={e => {
                              const val = e.target.value.replace(/\D/g, "");
                              field.onChange(val === "" ? 0 : parseInt(val));
                            }} 
                            placeholder="0"
                            className="h-11 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none" 
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
                <FormField
                  control={form.control}
                  name="serviceNotes"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-sm font-semibold text-slate-700">Service Notes</FormLabel>
                      <FormControl>
                        <Input placeholder="Additional notes for the invoice..." {...field} className="h-11" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                {/* Pricing Table */}
                <div className="mt-8 border-t pt-6">
                  <h3 className="text-lg font-bold mb-4 flex items-center gap-2 text-slate-800">
                    <FileText className="h-5 w-5 text-red-600" />
                    Estimated Pricing
                  </h3>
                  <div className="bg-slate-50 rounded-lg border overflow-hidden">
                    <div className="p-4 space-y-3">
                      {[...form.watch("services"), ...form.watch("ppfs"), ...form.watch("accessories")].map((item: any, idx: number) => (
                        <div key={idx} className="flex justify-between items-center text-sm">
                          <span className="text-slate-600">{item.name} {Number(item.quantity) > 1 ? `(x${item.quantity})` : ""}</span>
                          <span className="font-semibold">₹{((item.price || 0) * (item.quantity || 1)).toLocaleString()}</span>
                        </div>
                      ))}
                      {(form.watch("paintingDenting") || []).map((item, idx) => (
                        <div key={`paint-dent-${idx}`} className="flex justify-between items-center text-sm">
                          <span className="text-slate-600">Painting &amp; Denting — {item.panel} ({item.workType})</span>
                          <span className="font-semibold">₹{Number(item.price || 0).toLocaleString("en-IN")}</span>
                        </div>
                      ))}
                      {(form.watch("complimentaryItems") || []).map((item: any) => (
                        <div key={`complimentary-${item.id}`} className="flex justify-between items-center text-sm">
                          <span className="text-emerald-700">{item.name} <span className="text-xs">(Complimentary)</span></span>
                          <span className="font-semibold text-emerald-700">FREE</span>
                        </div>
                      ))}
                      {form.watch("laborCharge") > 0 && (
                        <div className="flex justify-between items-center text-sm">
                          <span className="text-slate-600">Labor Charge</span>
                          <span className="font-semibold">₹{form.watch("laborCharge").toLocaleString()}</span>
                        </div>
                      )}
                      
                      {form.watch("discount") > 0 && (
                        <div className="flex justify-between items-center text-sm text-red-600">
                          <span className="font-medium">Discount</span>
                          <span className="font-semibold">- ₹{form.watch("discount").toLocaleString()}</span>
                        </div>
                      )}
                      
                      <div className="border-t pt-2 mt-2 space-y-2">
                        {(() => {
                          const grandTotal = [...form.watch("services"), ...form.watch("ppfs"), ...form.watch("accessories")].reduce((acc, curr) => acc + ((Number(curr.price) || 0) * (Number(curr.quantity) || 1)), (form.watch("paintingDenting") || []).reduce((sum, item) => sum + Number(item.price || 0), 0)) +
                            Number(form.watch("laborCharge") || 0) -
                            Number(form.watch("discount") || 0);
                           const gstRate = Number(form.watch("gst") || 0);
                           const gstMode = form.watch("gstMode") || "exclusive";
                           const {
                             taxableSubtotal,
                             gstAmount,
                             totalAmount: totalWithGst,
                           } = calculateGstAmounts(grandTotal, gstRate, gstMode);
                            const { sgstAmount, cgstAmount } = splitGstAmount(gstAmount);
                          return (
                            <>
                              <div className="flex justify-between items-center text-sm font-medium">
                                 <span className="text-slate-500">
                                   Subtotal{gstMode === "inclusive" ? " (GST included)" : ""}
                                 </span>
                                <span>₹{Math.round(grandTotal).toLocaleString()}</span>
                              </div>
                              {gstRate > 0 && (
                                <>
                                  <div className="flex justify-between items-center text-sm font-medium text-slate-500">
                                    <span>SGST ({(gstRate / 2).toFixed(2)}%)</span>
                                      <span>₹{formatGstAmount(sgstAmount)}</span>
                                  </div>
                                  <div className="flex justify-between items-center text-sm font-medium text-slate-500">
                                    <span>CGST ({(gstRate / 2).toFixed(2)}%)</span>
                                      <span>₹{formatGstAmount(cgstAmount)}</span>
                                  </div>
                                </>
                              )}
                              <div className="flex justify-between items-center pt-2 border-t border-slate-200">
                                <span className="text-base font-bold text-slate-900">Total Estimated Cost</span>
                                <span className="text-xl font-black text-red-600">₹{Math.round(totalWithGst).toLocaleString()}</span>
                              </div>
                            </>
                          );
                        })()}
                      </div>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
              </>
            )}

            {isSelfKiosk ? (
              <div className="flex flex-col gap-3 pt-2 sm:flex-row">
                {kioskStep > 1 && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => goToKioskStep(kioskStep - 1)}
                    className="h-12 flex-1"
                  >
                    Back
                  </Button>
                )}
                {kioskStep < 3 ? (
                  <Button
                    type="button"
                    onClick={() => goToKioskStep(kioskStep + 1)}
                    className="h-12 flex-1 bg-red-600 font-bold hover:bg-red-700"
                  >
                    Continue to {kioskStep === 1 ? "Services" : "Billing"}
                  </Button>
                ) : (
                  <Button
                    type="button"
                    className="h-12 flex-1 bg-red-600 font-bold hover:bg-red-700"
                    disabled={createJobMutation.isPending}
                    onClick={() => onSubmit(form.getValues())}
                  >
                    {createJobMutation.isPending ? "Saving..." : "Continue to Business Assignment"}
                  </Button>
                )}
              </div>
            ) : (
              <div className="flex justify-end gap-4 pt-4">
                <Button type="button" variant="outline" onClick={() => setLocation(quotationId || isQuotationMode ? "/quotations" : "/job-cards")} className="h-12 px-8">
                  Cancel
                </Button>
                <Button
                  type="button"
                  className="h-12 px-8 bg-red-600 hover:bg-red-700 font-bold"
                  disabled={createJobMutation.isPending || createQuotationMutation.isPending}
                  onClick={async () => {
                    console.log("Update button clicked manually");
                    const data = form.getValues();
                    await onSubmit(data);
                  }}
                >
                  {createJobMutation.isPending || createQuotationMutation.isPending
                    ? "Saving..."
                    : isQuotationMode
                      ? quotationId ? "Continue to Save Changes" : "Continue to Quotation Details"
                      : quotationId
                        ? "Continue to Create Job Card"
                      : jobId
                        ? "Update Job Card"
                        : "Create Job Card"}
                </Button>
              </div>
            )}
          </form>
        </Form>

        <Dialog open={showAddAccessoryDialog} onOpenChange={setShowAddAccessoryDialog}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Add New Accessory</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <label className="text-sm font-semibold">Category Name</label>
                <Input 
                  value={newAccessoryData.category}
                  onChange={(e) => setNewAccessoryData(prev => ({ ...prev, category: e.target.value }))}
                  placeholder="e.g. Interior"
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-semibold">Accessory Name</label>
                <Input 
                  value={newAccessoryData.name}
                  onChange={(e) => setNewAccessoryData(prev => ({ ...prev, name: e.target.value }))}
                  placeholder="e.g. Seat Cover"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-sm font-semibold">Price (₹)</label>
                  <Input 
                    type="number"
                    value={newAccessoryData.price}
                    onChange={(e) => setNewAccessoryData(prev => ({ ...prev, price: e.target.value }))}
                    placeholder="0"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-semibold">Initial Stock Quantity</label>
                  <Input 
                    type="number"
                    value={newAccessoryData.quantity}
                    onChange={(e) => setNewAccessoryData(prev => ({ ...prev, quantity: e.target.value }))}
                    placeholder="100"
                  />
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setShowAddAccessoryDialog(false)}>Cancel</Button>
              <Button 
                className="bg-red-600 hover:bg-red-700"
                onClick={() => {
                  if (!newAccessoryData.category || !newAccessoryData.name || !newAccessoryData.price) {
                    toast({ title: "Error", description: "Please fill all required fields", variant: "destructive" });
                    return;
                  }
                  createAccessoryMutation.mutate({
                    category: newAccessoryData.category,
                    name: newAccessoryData.name,
                    price: Number(newAccessoryData.price),
                    quantity: Number(newAccessoryData.quantity || 0)
                  });
                }}
              >
                Save & Add to Job
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog open={showBusinessDialog} onOpenChange={setShowBusinessDialog}>
          <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="text-xl font-bold">
                {isQuotationMode
                  ? quotationId ? "Update Quotation Draft - Assign Business" : "Save Quotation Draft - Assign Business"
                  : quotationId ? "Create Job Card from Quotation" : "Complete Service - Assign Business"}
              </DialogTitle>
              <p className="text-sm text-muted-foreground mt-2">
                {isQuotationMode
                  ? "Choose the business for each item. Saving updates only the quotation draft."
                  : quotationId
                    ? "Confirm business assignments and payments. This creates a real job card and its invoices."
                    : "Select which business each service item belongs to. Separate invoices will be generated for each business."}
              </p>
            </DialogHeader>
            
            <div className="space-y-4 py-4">
              {pendingFormData?.services.map((item: any, i: number) => (
                <div key={`service-${i}`} className="flex items-center justify-between p-4 border rounded-lg bg-slate-50/50">
                  <div>
                    <p className="font-semibold text-slate-900">{item.name}</p>
                    <p className="text-sm text-slate-500">₹{item.price}</p>
                  </div>
                  <div className="w-48">
                    <p className="text-[10px] font-bold text-slate-400 mb-1 uppercase tracking-wider">Assign To</p>
                    <Select 
                      value={businessAssignments[`service-${i}`]} 
                      onValueChange={(val: any) => setBusinessAssignments(prev => ({ ...prev, [`service-${i}`]: val }))}
                    >
                      <SelectTrigger className="h-9">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Auto Gamma">Auto Gamma</SelectItem>
                        <SelectItem value="AGNX">AGNX</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              ))}

              {pendingFormData?.ppfs.map((item: any, i: number) => (
                <div key={`ppf-${i}`} className="flex items-center justify-between p-4 border rounded-lg bg-slate-50/50">
                  <div>
                    <p className="font-semibold text-slate-900">{item.name}</p>
                    <p className="text-sm text-slate-500">₹{item.price}</p>
                  </div>
                  <div className="w-48">
                    <p className="text-[10px] font-bold text-slate-400 mb-1 uppercase tracking-wider">Assign To</p>
                    <Select 
                      value={businessAssignments[`ppf-${i}`]} 
                      onValueChange={(val: any) => setBusinessAssignments(prev => ({ ...prev, [`ppf-${i}`]: val }))}
                    >
                      <SelectTrigger className="h-9">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Auto Gamma">Auto Gamma</SelectItem>
                        <SelectItem value="AGNX">AGNX</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              ))}

              {pendingFormData?.accessories.map((item: any, i: number) => (
                <div key={`accessory-${i}`} className="flex items-center justify-between p-4 border rounded-lg bg-slate-50/50">
                  <div>
                    <p className="font-semibold text-slate-900">{item.name}</p>
                    <p className="text-sm text-slate-500">₹{item.price}</p>
                  </div>
                  <div className="w-48">
                    <p className="text-[10px] font-bold text-slate-400 mb-1 uppercase tracking-wider">Assign To</p>
                    <Select 
                      value={businessAssignments[`accessory-${i}`]} 
                      onValueChange={(val: any) => setBusinessAssignments(prev => ({ ...prev, [`accessory-${i}`]: val }))}
                    >
                      <SelectTrigger className="h-9">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Auto Gamma">Auto Gamma</SelectItem>
                        <SelectItem value="AGNX">AGNX</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              ))}

              {(pendingFormData?.paintingDenting || []).map((item: any, i: number) => (
                <div key={`paintingDenting-${i}`} className="flex items-center justify-between p-4 border border-amber-200 rounded-lg bg-amber-50/40">
                  <div>
                    <p className="font-semibold text-slate-900">Painting &amp; Denting — {item.panel}</p>
                    <p className="text-sm text-slate-500">{item.workType} · ₹{Number(item.price || 0).toLocaleString("en-IN")}</p>
                  </div>
                  <div className="w-48">
                    <p className="text-[10px] font-bold text-slate-400 mb-1 uppercase tracking-wider">Assign Invoice To</p>
                    <Select
                      value={businessAssignments[`paintingDenting-${i}`] || "Auto Gamma"}
                      onValueChange={(val: any) => setBusinessAssignments(prev => ({ ...prev, [`paintingDenting-${i}`]: val }))}
                    >
                      <SelectTrigger className="h-9">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Auto Gamma">Auto Gamma</SelectItem>
                        <SelectItem value="AGNX">AGNX</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              ))}

              {(pendingFormData?.complimentaryItems || []).map((item: any, i: number) => (
                <div key={`complimentary-${i}`} className="flex items-center justify-between p-4 border border-emerald-200 rounded-lg bg-emerald-50/50">
                  <div>
                    <p className="font-semibold text-slate-900">{item.name}</p>
                    <p className="text-sm font-semibold text-emerald-700">Complimentary — FREE</p>
                  </div>
                  <div className="w-48">
                    <p className="text-[10px] font-bold text-slate-400 mb-1 uppercase tracking-wider">Include On Invoice</p>
                    <Select
                      value={businessAssignments[`complimentary-${i}`] || "Auto Gamma"}
                      onValueChange={(val: any) => setBusinessAssignments(prev => ({ ...prev, [`complimentary-${i}`]: val }))}
                    >
                      <SelectTrigger className="h-9">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Auto Gamma">Auto Gamma</SelectItem>
                        <SelectItem value="AGNX">AGNX</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              ))}

              {pendingFormData && pendingFormData.laborCharge > 0 && (
                <div className="flex items-center justify-between p-4 border rounded-lg bg-slate-50/50">
                  <div>
                    <p className="font-semibold text-slate-900">Labor Charge</p>
                    <p className="text-sm text-slate-500">₹{pendingFormData.laborCharge}</p>
                  </div>
                  <div className="w-48">
                    <p className="text-[10px] font-bold text-slate-400 mb-1 uppercase tracking-wider">Assign To</p>
                    <Select 
                      value={laborBusiness} 
                      onValueChange={(val: any) => setLaborBusiness(val)}
                    >
                      <SelectTrigger className="h-9">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Auto Gamma">Auto Gamma</SelectItem>
                        <SelectItem value="AGNX">AGNX</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              )}

              {pendingFormData && Number(pendingFormData.discount) > 0 && (
                <div className="pt-4 border-t space-y-4">
                  <div className="flex items-center justify-between p-4 border rounded-lg bg-slate-50/50">
                    <div>
                      <p className="font-semibold text-slate-900">Discount</p>
                      <p className="text-sm text-slate-500">₹{pendingFormData.discount}</p>
                    </div>
                    <div className="w-48">
                      <p className="text-[10px] font-bold text-slate-400 mb-1 uppercase tracking-wider">Assign To</p>
                      <Select 
                        value={discountBusiness} 
                        onValueChange={(val: any) => setDiscountBusiness(val)}
                      >
                        <SelectTrigger className="h-9">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Auto Gamma">Auto Gamma</SelectItem>
                          <SelectItem value="AGNX">AGNX</SelectItem>
                          <SelectItem value="Split">Split</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  {discountBusiness === "Split" && (
                    <div className="grid grid-cols-2 gap-4 p-4 border rounded-lg bg-red-50/30">
                      <div className="space-y-1.5">
                        <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Auto Gamma Portion (₹)</label>
                        <Input 
                          type="number"
                          value={discountSplit.autoGamma}
                          onChange={(e) => {
                            const val = Number(e.target.value) || 0;
                            const target = Number(pendingFormData.discount) || 0;
                            if (val > target) {
                              setDiscountSplit({ autoGamma: target, agnx: 0 });
                            } else {
                              setDiscountSplit({ autoGamma: val, agnx: Math.max(0, target - val) });
                            }
                          }}
                          className="h-9"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">AGNX Portion (₹)</label>
                        <Input 
                          type="number"
                          value={discountSplit.agnx}
                          onChange={(e) => {
                            const val = Number(e.target.value) || 0;
                            const target = Number(pendingFormData.discount) || 0;
                            if (val > target) {
                              setDiscountSplit({ autoGamma: 0, agnx: target });
                            } else {
                              setDiscountSplit({ agnx: val, autoGamma: Math.max(0, target - val) });
                            }
                          }}
                          className="h-9"
                        />
                      </div>
                      <div className="col-span-2 text-[10px] font-medium text-slate-500 text-center">
                        Total Split: ₹{(Number(discountSplit.autoGamma) + Number(discountSplit.agnx)).toLocaleString()} / Target: ₹{Number(pendingFormData.discount).toLocaleString()}
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="pt-4 border-t space-y-4">
                {(() => {
                  // Compute which businesses are active based on current assignments
                  const activeBizSet = new Set<string>();
                  (pendingFormData?.services || []).forEach((_: any, i: number) => activeBizSet.add(businessAssignments[`service-${i}`] || "Auto Gamma"));
                  (pendingFormData?.ppfs || []).forEach((_: any, i: number) => activeBizSet.add(businessAssignments[`ppf-${i}`] || "Auto Gamma"));
                  (pendingFormData?.accessories || []).forEach((_: any, i: number) => activeBizSet.add(businessAssignments[`accessory-${i}`] || "Auto Gamma"));
                  (pendingFormData?.paintingDenting || []).forEach((_: any, i: number) => {
                    activeBizSet.add(businessAssignments[`paintingDenting-${i}`] || "Auto Gamma");
                  });
                  if ((pendingFormData?.laborCharge || 0) > 0 && laborBusiness) activeBizSet.add(laborBusiness);
                  const isMultiBiz = activeBizSet.size > 1;

                  if (isQuotationMode) {
                    return (
                      <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                        This is quotation-only mode. No payment will be recorded, and saving will not create a job card, invoice, or stock deduction.
                      </div>
                    );
                  }

                  if (isMultiBiz) {
                    // Compute per-business subtotals
                    const bizTotals: Record<string, number> = {};
                    (pendingFormData?.services || []).forEach((s: any, i: number) => {
                      const biz = businessAssignments[`service-${i}`] || "Auto Gamma";
                      bizTotals[biz] = (bizTotals[biz] || 0) + Number(s.price || 0);
                    });
                    (pendingFormData?.ppfs || []).forEach((p: any, i: number) => {
                      const biz = businessAssignments[`ppf-${i}`] || "Auto Gamma";
                      bizTotals[biz] = (bizTotals[biz] || 0) + Number(p.price || 0);
                    });
                    (pendingFormData?.accessories || []).forEach((a: any, i: number) => {
                      const biz = businessAssignments[`accessory-${i}`] || "Auto Gamma";
                      bizTotals[biz] = (bizTotals[biz] || 0) + (Number(a.price || 0) * (Number(a.quantity) || 1));
                    });
                    (pendingFormData?.paintingDenting || []).forEach((item: any, i: number) => {
                      const biz = businessAssignments[`paintingDenting-${i}`] || "Auto Gamma";
                      bizTotals[biz] = (bizTotals[biz] || 0) + Number(item.price || 0);
                    });
                    if ((pendingFormData?.laborCharge || 0) > 0 && laborBusiness) {
                      bizTotals[laborBusiness] = (bizTotals[laborBusiness] || 0) + Number(pendingFormData.laborCharge || 0);
                    }
                     const gstRate = Number(pendingFormData?.gst || 0);
                     const gstMode = pendingFormData?.gstMode || "exclusive";
                     Object.keys(bizTotals).forEach((biz) => {
                       const businessDiscount =
                         discountBusiness === "Split"
                           ? biz === "Auto Gamma"
                             ? Number(discountSplit.autoGamma) || 0
                             : Number(discountSplit.agnx) || 0
                           : discountBusiness === biz
                             ? Number(pendingFormData?.discount || 0)
                             : 0;
                       const businessSubtotal = Math.max(0, bizTotals[biz] - businessDiscount);
                       bizTotals[biz] = calculateGstAmounts(
                         businessSubtotal,
                          biz === "Auto Gamma" ? gstRate : 0,
                         gstMode,
                       ).totalAmount;
                     });
                    const today = new Date().toISOString().split("T")[0];

                    return (
                      <div className="space-y-3">
                        <h4 className="text-sm font-semibold text-slate-900">Payment Details</h4>
                        <p className="text-xs text-muted-foreground">Enter how much has been paid for each business invoice separately.</p>
                        {Array.from(activeBizSet).map(biz => {
                          const total = bizTotals[biz] || 0;
                          const d = perBusinessPayments[biz] || { amount: "", method: "Cash", date: today };
                          const paid = Number(d.amount) || 0;
                          const remaining = Math.max(0, total - paid);
                          return (
                            <div key={biz} className="border rounded-lg p-3 space-y-3 bg-slate-50/50">
                              <div className="flex items-center justify-between">
                                <span className="text-sm font-bold text-slate-900">{biz}</span>
                                <div className="flex gap-3 text-right">
                                  <div>
                                    <span className="text-[10px] font-bold text-slate-400 uppercase block leading-none mb-0.5">Invoice Total</span>
                                    <span className="text-sm font-semibold text-slate-700">₹{total.toLocaleString()}</span>
                                  </div>
                                  <div>
                                    <span className="text-[10px] font-bold text-slate-400 uppercase block leading-none mb-0.5">Remaining</span>
                                    <span className={`text-sm font-semibold ${remaining > 0 ? "text-red-600" : "text-green-600"}`}>₹{remaining.toLocaleString()}</span>
                                    {total <= 0 && <span className="block text-[10px] font-bold text-green-700">Paid · No amount due</span>}
                                  </div>
                                </div>
                              </div>
                              <div className="flex flex-col gap-3 sm:flex-row">
                                <div className="min-w-0 flex-1">
                                  <label className="text-[10px] font-bold text-slate-400 mb-1 block uppercase tracking-wider">Method</label>
                                  <Select value={d.method} onValueChange={(val) => updatePerBizPayment(biz, "method", val)}>
                                    <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                                    <SelectContent>
                                      {PAYMENT_METHODS.map(method => <SelectItem key={method} value={method}>{method}</SelectItem>)}
                                    </SelectContent>
                                  </Select>
                                </div>
                                <div className="min-w-0 flex-1">
                                  <label className="text-[10px] font-bold text-slate-400 mb-1 block uppercase tracking-wider">Date</label>
                                  <Input type="date" value={d.date || today} onChange={(e) => updatePerBizPayment(biz, "date", e.target.value)} className="h-9 min-w-0 max-w-full px-2 text-sm" />
                                </div>
                                <div className="min-w-0 flex-1">
                                  <label className="text-[10px] font-bold text-slate-400 mb-1 block uppercase tracking-wider">Amount Paid (₹)</label>
                                  <Input
                                    type="text" inputMode="decimal"
                                    value={d.amount}
                                    onChange={(e) => {
                                      const raw = e.target.value.replace(/[^0-9.]/g, "");
                                      const num = parseFloat(raw);
                                      const capped = !isNaN(num) && num > total ? String(total) : raw;
                                      updatePerBizPayment(biz, "amount", capped);
                                    }}
                                    placeholder="0"
                                    className={`h-9 ${Number(d.amount) > total ? "border-red-500 focus-visible:ring-red-500" : ""}`}
                                  />
                                  {Number(d.amount) > total && (
                                    <p className="text-[10px] text-red-500 mt-0.5">Cannot exceed ₹{total.toLocaleString()}</p>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    );
                  }

                  // Single business — original UI
                  const singleBusiness = Array.from(activeBizSet)[0] || "Auto Gamma";
                  const singleBusinessTotal = getSingleBusinessInvoiceTotal(singleBusiness);
                  const singleBusinessHasNoBalance = singleBusinessTotal <= 0;
                  return (
                    <>
                      <div className="flex items-center justify-between">
                        <div className="space-y-0.5">
                          <label className="text-sm font-bold">Mark as Paid</label>
                          <p className="text-xs text-muted-foreground">
                            {singleBusinessHasNoBalance
                              ? "No amount is due. This invoice will be marked as paid."
                              : "Enter the amount received below. Invoice status is based on that amount."}
                          </p>
                        </div>
                        <div className="flex items-center h-9">
                          <input type="checkbox" checked={singleBusinessHasNoBalance || markAsPaid} disabled={singleBusinessHasNoBalance} onChange={(e) => {
                            setMarkAsPaid(e.target.checked);
                          }} className="h-5 w-5 rounded border-gray-300 text-red-600 focus:ring-red-600" />
                        </div>
                      </div>

                       {markAsPaid && !singleBusinessHasNoBalance && (() => {
                           const invoiceTotal = singleBusinessTotal;
                         const totalPaid = payments.reduce((acc, p) => acc + Number(p.amount || 0), 0);
                         const remaining = Math.max(0, invoiceTotal - totalPaid);

                         return (
                           <div className="space-y-4 animate-in fade-in slide-in-from-top-2 duration-200">
                             <div className="flex items-center justify-between bg-red-50 p-3 rounded-lg border border-red-100">
                               <div className="flex items-center gap-2 text-red-700">
                                 <FileText className="h-4 w-4" />
                                 <span className="text-sm font-bold uppercase tracking-wider">Total Invoice Amount:</span>
                                 <span className="text-lg font-black tracking-tight">₹{Math.round(invoiceTotal).toLocaleString()}</span>
                               </div>
                               <div className="flex gap-4">
                                 <div className="text-right">
                                   <span className="text-[10px] font-bold text-slate-400 uppercase block leading-none mb-1">Total Paid</span>
                                   <span className="text-sm font-bold text-slate-700">₹{totalPaid.toLocaleString()}</span>
                                 </div>
                                 <div className="text-right">
                                   <span className="text-[10px] font-bold text-slate-400 uppercase block leading-none mb-1">Remaining</span>
                                   <span className={`text-sm font-bold ${remaining > 0 ? "text-red-600" : "text-green-600"}`}>
                                     ₹{Math.round(remaining).toLocaleString()}
                                   </span>
                                 </div>
                               </div>
                             </div>

                          <div className="flex items-center justify-between">
                            <h4 className="text-sm font-semibold text-slate-900">Payment Details</h4>
                            <Button type="button" variant="outline" size="sm" onClick={handleAddPayment} className="h-8">Add Payment Method</Button>
                          </div>

                          {payments.map((payment, index) => (
                            <div key={index} className="relative group flex flex-col items-stretch gap-3 rounded-md bg-slate-50 p-3 sm:flex-row sm:items-end">
                              <div className="min-w-0 flex-1 sm:min-w-[140px]">
                                <label className="text-[10px] font-bold text-slate-400 mb-1 block uppercase tracking-wider">Method</label>
                                <Select value={payment.method} onValueChange={(val) => handlePaymentChange(index, "method", val)}>
                                  <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                                  <SelectContent>
                                    {PAYMENT_METHODS.map(method => <SelectItem key={method} value={method}>{method}</SelectItem>)}
                                  </SelectContent>
                                </Select>
                              </div>
                              <div className="min-w-0 flex-1 sm:min-w-[140px]">
                                <label className="text-[10px] font-bold text-slate-400 mb-1 block uppercase tracking-wider">Date</label>
                                <Input type="date" value={payment.date} onChange={(e) => handlePaymentChange(index, "date", e.target.value)} className="h-9 min-w-0 max-w-full px-2 text-sm" />
                              </div>
                              <div className="min-w-0 flex-1 sm:min-w-[120px]">
                                <label className="text-[10px] font-bold text-slate-400 mb-1 block uppercase tracking-wider">Amount</label>
                                <Input type="text" inputMode="decimal" value={payment.amount} onChange={(e) => handlePaymentChange(index, "amount", e.target.value)} placeholder="0" className="h-9" />
                              </div>
                              <div className="flex-none">
                                {payments.length > 1 && (
                                  <Button type="button" variant="ghost" size="icon" onClick={() => handleRemovePayment(index)} className="h-9 w-9 text-slate-300 hover:text-red-600 hover:bg-red-50">
                                    <Trash2 className="h-4 w-4" />
                                  </Button>
                                )}
                              </div>
                            </div>
                          ))}
                           </div>
                         );
                       })()}
                    </>
                  );
                })()}
              </div>
            </div>

            <DialogFooter className="gap-2 sm:gap-0">
              <Button variant="outline" onClick={() => setShowBusinessDialog(false)}>Cancel</Button>
              <Button 
                className="bg-red-600 hover:bg-red-700 text-white" 
                onClick={handleCompleteWithBusiness}
                disabled={createJobMutation.isPending || createQuotationMutation.isPending}
              >
                {createQuotationMutation.isPending
                  ? "Saving Draft..."
                  : createJobMutation.isPending
                    ? "Generating..."
                    : isQuotationMode
                      ? quotationId ? "Save Quotation Changes" : "Save Quotation Draft"
                      : quotationId ? "Create Job Card & Generate Invoice" : "Complete & Generate Invoice"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        </div>

        {isResellMode && (
          <CreateResellForm
            open
            onClose={() => setIsResellMode(false)}
            accessories={accessories}
            ppfs={ppfMasters}
            buyers={resellBuyers}
            variant="jobCard"
          />
        )}
      </div>
  );

  return isSelfKiosk ? (
    <>
      <div className="kiosk-screen min-h-[100dvh] overflow-x-clip bg-slate-50 text-slate-900">{pageContent}</div>
      {viewingKioskInvoice && typeof document !== "undefined" &&
        createPortal(
          <div id="invoice-print-root" aria-hidden="true">
            <PrintableInvoice invoice={viewingKioskInvoice} elementId="printable-invoice" />
          </div>,
          document.body,
        )}
      <style>{`
        @media print {
          @page { size: A4 portrait; margin: 0; }
          body.invoice-printing {
            width: 210mm !important;
            min-height: 297mm !important;
            margin: 0 !important;
            padding: 0 !important;
            background: #fff !important;
          }
          body.invoice-printing > *:not(#invoice-print-root) {
            display: none !important;
          }
          body.invoice-printing #invoice-print-root {
            display: block !important;
            visibility: visible !important;
            position: relative !important;
            width: 210mm !important;
            min-height: 297mm !important;
            box-sizing: border-box !important;
            margin: 0 !important;
            padding: 0 !important;
            overflow: visible !important;
          }
          body.invoice-printing #printable-invoice,
          body.invoice-printing #printable-invoice * {
            visibility: visible !important;
          }
          body.invoice-printing #printable-invoice {
            position: relative !important;
            width: 210mm !important;
            min-height: 297mm !important;
            box-sizing: border-box !important;
            padding: 15mm !important;
          }
          body.invoice-printing .no-print { display: none !important; }
        }
      `}</style>
    </>
  ) : (
    <Layout>{pageContent}</Layout>
  );
}
