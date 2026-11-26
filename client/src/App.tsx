import { Switch, Route, Redirect, useLocation } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";
import LoginPage from "@/pages/login";
import DashboardPage from "@/pages/dashboard";
import AppointmentsPage from "@/pages/appointments";
import MastersPage from "@/pages/masters";
import AccessoryCategoryDetail from "@/pages/accessory-category-detail";
import TechniciansPage from "@/pages/technicians";
import SettingsPage from "@/pages/settings";
import InquiryPage from "@/pages/inquiry";
import InvoicePage, { InvoicePdfPreviewPage } from "@/pages/invoice";
import QuotationsPage from "@/pages/quotations";
import CustomersPage from "@/pages/customers";
import CustomerDetailPage from "@/pages/customer-detail";
import TicketsPage from "@/pages/tickets";
import OldCustomersPage from "@/pages/old-customers";
import { useAuth } from "@/hooks/use-auth";
import { Loader2 } from "lucide-react";
import { useEffect } from "react";

// Protected Route Wrapper
function ProtectedRoute({ component: Component }: { component: React.ComponentType }) {
  const { user, isLoading } = useAuth();
  const [currentLocation] = useLocation();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!user) {
    return (
      <Redirect
        to={`/?redirect=${encodeURIComponent(currentLocation || "/dashboard")}`}
      />
    );
  }

  return <Component />;
}

// Public Route Wrapper (redirects to dashboard if already logged in)
function PublicRoute({ component: Component }: { component: React.ComponentType }) {
  const { user, isLoading } = useAuth();
  const [currentLocation] = useLocation();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-black">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (user) {
    const redirectTarget = new URLSearchParams(
      window.location.search,
    ).get("redirect");
    const safeRedirectTarget =
      redirectTarget &&
      redirectTarget.startsWith("/") &&
      !redirectTarget.startsWith("//")
        ? redirectTarget
        : "/dashboard";

    return <Redirect to={safeRedirectTarget} />;
  }

  return <Component />;
}

function ScrollToTop() {
  const [location] = useLocation();

  useEffect(() => {
    window.history.scrollRestoration = "manual";
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, [location]);

  return null;
}

import WhatsAppInquiriesPage from "@/pages/whatsapp-inquiries";
import WhatsAppLiveChatPage from "@/pages/whatsapp-live-chat";
import WhatsAppDailyInquiriesPage from "@/pages/whatsapp-inquiries-daily";
import AddJobPage from "@/pages/add-job";
import JobCardsPage from "@/pages/job-cards";
import JobDetailsPage from "@/pages/job-details";
import VendorManagementPage from "@/pages/vendor-management";
import ExpensesPage from "@/pages/expenses";
import AnalyticsPage from "@/pages/analytics";
import WarrantyPage from "@/pages/warranty";
import ResellPage from "@/pages/resell-management";
import {
  ResellBuyerDetailsPage,
  ResellInventoryDetailsPage,
  ResellSaleDetailsPage,
} from "@/pages/resell-details";
import EmployeeLoansPage, { EmployeeLoanDetailsPage } from "@/pages/employee-loans";
import PosPage from "@/pages/pos";

function Router() {
  return (
    <Switch>
      <Route path="/invoice-pdf">
        <InvoicePdfPreviewPage />
      </Route>
      <Route path="/">
        <PublicRoute component={LoginPage} />
      </Route>
      
      <Route path="/dashboard">
        <ProtectedRoute component={DashboardPage} />
      </Route>

      <Route path="/inquiry">
        <ProtectedRoute component={InquiryPage} />
      </Route>
      <Route path="/job-cards"><ProtectedRoute component={JobCardsPage} /></Route>
      <Route path="/job-cards/:id"><ProtectedRoute component={JobDetailsPage} /></Route>
      <Route path="/selfkiosk"><ProtectedRoute component={AddJobPage} /></Route>
      <Route path="/add-job"><ProtectedRoute component={AddJobPage} /></Route>
      <Route path="/pos"><ProtectedRoute component={PosPage} /></Route>
      <Route path="/customers"><ProtectedRoute component={CustomersPage} /></Route>
      <Route path="/customers/:phone"><ProtectedRoute component={CustomerDetailPage} /></Route>
      <Route path="/invoice"><ProtectedRoute component={InvoicePage} /></Route>
      <Route path="/invoice/:phone"><ProtectedRoute component={InvoicePage} /></Route>
      <Route path="/quotations"><ProtectedRoute component={QuotationsPage} /></Route>
      <Route path="/technicians"><ProtectedRoute component={TechniciansPage} /></Route>
      <Route path="/appointments"><ProtectedRoute component={AppointmentsPage} /></Route>
      <Route path="/tickets"><ProtectedRoute component={TicketsPage} /></Route>
      <Route path="/old-customers"><ProtectedRoute component={OldCustomersPage} /></Route>
      <Route path="/masters">
        <ProtectedRoute component={MastersPage} />
      </Route>
      <Route path="/masters/accessory-category/:id">
        <ProtectedRoute component={AccessoryCategoryDetail} />
      </Route>
      <Route path="/settings">
        <ProtectedRoute component={SettingsPage} />
      </Route>

      <Route path="/vendor-management">
        <ProtectedRoute component={VendorManagementPage} />
      </Route>

      <Route path="/expenses">
        <ProtectedRoute component={ExpensesPage} />
      </Route>

      <Route path="/analytics">
        <ProtectedRoute component={AnalyticsPage} />
      </Route>

      <Route path="/warranty">
        <ProtectedRoute component={WarrantyPage} />
      </Route>

      <Route path="/resell/sales/:id">
        <ProtectedRoute component={ResellSaleDetailsPage} />
      </Route>
      <Route path="/resell/buyers/:key">
        <ProtectedRoute component={ResellBuyerDetailsPage} />
      </Route>
      <Route path="/resell/inventory/:type">
        <ProtectedRoute component={ResellInventoryDetailsPage} />
      </Route>
      <Route path="/resell">
        <ProtectedRoute component={ResellPage} />
      </Route>
      <Route path="/employee-loans/:id">
        <ProtectedRoute component={EmployeeLoanDetailsPage} />
      </Route>
      <Route path="/employee-loans">
        <ProtectedRoute component={EmployeeLoansPage} />
      </Route>

      <Route path="/whatsapp-inquiries">
        <ProtectedRoute component={WhatsAppInquiriesPage} />
      </Route>
      <Route path="/whatsapp-inquiries-daily">
        <ProtectedRoute component={WhatsAppDailyInquiriesPage} />
      </Route>
      <Route path="/whatsapp-live-chat">
        <ProtectedRoute component={WhatsAppLiveChatPage} />
      </Route>

      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <ScrollToTop />
        <Router />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
