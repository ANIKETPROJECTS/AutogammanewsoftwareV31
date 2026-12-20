import { useMemo, useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { api } from "@shared/routes";
import { Appointment, InsertAppointment, AppointmentStatus } from "@shared/schema";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Layout } from "@/components/layout/layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Form, FormControl, FormField, FormItem, FormLabel, FormMessage,
} from "@/components/ui/form";
import { Badge } from "@/components/ui/badge";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { insertAppointmentSchema } from "@shared/schema";
import { useToast } from "@/hooks/use-toast";
import {
  CalendarDays, ChevronLeft, ChevronRight, Clock, Search, Trash2,
  CheckCircle2, XCircle, Plus, CalendarClock, CarFront, Phone,
  ListFilter, LayoutGrid, CalendarRange, RefreshCw, Wrench,
} from "lucide-react";
import {
  addDays, addMonths, eachDayOfInterval, endOfMonth, endOfWeek,
  format, isSameDay, isSameMonth, isToday, parseISO, startOfMonth,
  startOfWeek, subMonths,
} from "date-fns";
import { ConfirmActionDialog } from "@/components/confirm-action-dialog";

type CalendarView = "WEEK" | "MONTH" | "LIST";
const weekOptions = { weekStartsOn: 1 as const };

function appointmentDate(value: string) {
  // Appointment dates are either date-only values or ISO strings. Keep date-only
  // values in local time rather than letting the browser shift them by timezone.
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split("-").map(Number);
    return new Date(year, month - 1, day);
  }
  return parseISO(value);
}

function appointmentTime(value: string) {
  const [hours, minutes] = value.split(":").map(Number);
  const date = new Date();
  date.setHours(hours || 0, minutes || 0, 0, 0);
  return format(date, "h:mm a");
}

export default function AppointmentsPage() {
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [priorityFilter, setPriorityFilter] = useState("ALL");
  const [sortOrder, setSortOrder] = useState<"OLDEST" | "NEWEST">("NEWEST");
  const [view, setView] = useState<CalendarView>("WEEK");
  const [anchorDate, setAnchorDate] = useState(new Date());
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingAppointment, setEditingAppointment] = useState<Appointment | null>(null);
  const [appointmentToDelete, setAppointmentToDelete] = useState<Appointment | null>(null);

  const {
    data: appointments = [],
    isLoading,
    isError,
    refetch,
  } = useQuery<Appointment[]>({ queryKey: [api.appointments.list.path] });

  const createMutation = useMutation({
    mutationFn: async (data: InsertAppointment) => {
      const res = await apiRequest(api.appointments.create.method, api.appointments.create.path, data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [api.appointments.list.path] });
      queryClient.invalidateQueries({ queryKey: [api.dashboard.get.path] });
      setIsFormOpen(false);
      setEditingAppointment(null);
      toast({ title: "Appointment booked successfully" });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: Partial<Appointment> }) => {
      const res = await apiRequest("PATCH", `/api/appointments/${id}`, data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [api.appointments.list.path] });
      queryClient.invalidateQueries({ queryKey: [api.dashboard.get.path] });
      setIsFormOpen(false);
      setEditingAppointment(null);
      toast({ title: "Appointment updated" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await apiRequest("DELETE", `/api/appointments/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [api.appointments.list.path] });
      queryClient.invalidateQueries({ queryKey: [api.dashboard.get.path] });
      toast({ title: "Appointment deleted" });
    },
  });

  const form = useForm<InsertAppointment>({
    resolver: zodResolver(insertAppointmentSchema),
    defaultValues: {
      customerName: "",
      phone: "",
      vehicleInfo: "",
      serviceType: "",
      date: format(new Date(), "yyyy-MM-dd"),
      time: "09:00",
      priority: "MEDIUM",
    },
  });

  const filteredAppointments = useMemo(() => appointments
    .filter((appointment) => {
      const needle = searchTerm.trim().toLowerCase();
      const matchesSearch = !needle ||
        appointment.customerName.toLowerCase().includes(needle) ||
        appointment.phone.includes(needle) ||
        appointment.vehicleInfo.toLowerCase().includes(needle) ||
        appointment.serviceType.toLowerCase().includes(needle);
      return matchesSearch &&
        (statusFilter === "ALL" || appointment.status === statusFilter) &&
        (priorityFilter === "ALL" || appointment.priority === priorityFilter);
    })
    .sort((a, b) => {
      const dateA = new Date(`${a.date.slice(0, 10)}T${a.time}`).getTime();
      const dateB = new Date(`${b.date.slice(0, 10)}T${b.time}`).getTime();
      return sortOrder === "OLDEST" ? dateA - dateB : dateB - dateA;
    }), [appointments, searchTerm, statusFilter, priorityFilter, sortOrder]);

  const formDate = () => format(new Date(), "yyyy-MM-dd");
  const resetForm = () => {
    setEditingAppointment(null);
    form.reset({
      customerName: "", phone: "", vehicleInfo: "", serviceType: "",
      date: formDate(), time: "09:00", priority: "MEDIUM",
    });
  };

  const openReschedule = (appointment: Appointment) => {
    setEditingAppointment(appointment);
    form.reset({
      customerName: appointment.customerName,
      phone: appointment.phone,
      vehicleInfo: appointment.vehicleInfo,
      serviceType: appointment.serviceType,
      date: appointment.date.slice(0, 10),
      time: appointment.time,
      priority: appointment.priority,
    });
    setIsFormOpen(true);
  };

  const openNewAppointment = () => {
    resetForm();
    setIsFormOpen(true);
  };

  const openNewAppointmentForDate = (date: string) => {
    resetForm();
    form.setValue("date", date);
    setIsFormOpen(true);
  };

  const onSubmit = (data: InsertAppointment) => {
    if (editingAppointment?.id) {
      updateMutation.mutate({ id: editingAppointment.id, data });
    } else {
      createMutation.mutate(data);
    }
  };

  const createJobCardFromAppointment = (appointment: Appointment) => {
    const params = new URLSearchParams({
      name: appointment.customerName,
      phone: appointment.phone,
      fromAppointment: "1",
    });
    setLocation(`/add-job?${params.toString()}`);
  };

  const setAppointmentStatus = (appointment: Appointment, status: AppointmentStatus) => {
    if (appointment.id) updateMutation.mutate({ id: appointment.id, data: { status } });
  };

  const getPriorityBadge = (priority: string) => {
    const styles: Record<string, string> = {
      HIGH: "border-rose-200 bg-rose-50 text-rose-700",
      MEDIUM: "border-amber-200 bg-amber-50 text-amber-800",
      LOW: "border-teal-200 bg-teal-50 text-teal-800",
    };
    return <Badge variant="outline" className={`rounded-md px-2 py-0.5 text-[10px] font-bold tracking-[.08em] ${styles[priority] || ""}`}>{priority}</Badge>;
  };

  const getStatusBadge = (status: AppointmentStatus, reason?: string) => {
    const styles: Record<string, string> = {
      SCHEDULED: "border-sky-200 bg-sky-50 text-sky-800",
      DONE: "border-emerald-200 bg-emerald-50 text-emerald-800",
      CANCELLED: "border-stone-200 bg-stone-100 text-stone-600",
    };
    return (
      <span className="inline-flex flex-col items-start gap-1">
        <Badge variant="outline" className={`rounded-md px-2 py-0.5 text-[10px] font-bold tracking-[.06em] ${styles[status] || ""}`}>{status}</Badge>
        {status === "CANCELLED" && reason && <span className="max-w-36 truncate text-[10px] text-muted-foreground" title={reason}>{reason}</span>}
      </span>
    );
  };

  const openCancelPrompt = (appointment: Appointment) => {
    const reason = window.prompt("Enter cancellation reason:");
    if (reason !== null && appointment.id) {
      updateMutation.mutate({ id: appointment.id, data: { status: "CANCELLED", cancelReason: reason } });
    }
  };

  const goToToday = () => setAnchorDate(new Date());
  const navigateCalendar = (direction: -1 | 1) => {
    setAnchorDate((current) => view === "MONTH"
      ? (direction < 0 ? subMonths(current, 1) : addMonths(current, 1))
      : addDays(current, direction * 7));
  };
  const periodLabel = view === "MONTH"
    ? format(anchorDate, "MMMM yyyy")
    : view === "LIST"
      ? "All appointments"
      : (() => {
      const start = startOfWeek(anchorDate, weekOptions);
      const end = addDays(start, 6);
      return format(start, "MMM d") + (start.getMonth() === end.getMonth() ? ` – ${format(end, "d, yyyy")}` : ` – ${format(end, "MMM d, yyyy")}`);
    })();

  const rangeDays = view === "MONTH"
    ? eachDayOfInterval({
      start: startOfWeek(startOfMonth(anchorDate), weekOptions),
      end: endOfWeek(endOfMonth(anchorDate), weekOptions),
    })
    : Array.from({ length: 7 }, (_, index) => addDays(startOfWeek(anchorDate, weekOptions), index));

  const dayAppointments = (day: Date) => filteredAppointments
    .filter((appointment) => isSameDay(appointmentDate(appointment.date), day))
    .sort((a, b) => a.time.localeCompare(b.time));

  const counts = useMemo(() => ({
    total: appointments.length,
    scheduled: appointments.filter((item) => item.status === "SCHEDULED").length,
    today: appointments.filter((item) => isSameDay(appointmentDate(item.date), new Date()) && item.status === "SCHEDULED").length,
  }), [appointments]);

  const AppointmentEvent = ({ appointment, compact = false }: { appointment: Appointment; compact?: boolean }) => (
    <button
      type="button"
      onClick={() => openReschedule(appointment)}
      className={`group/event block w-full rounded-md border-l-[3px] px-2.5 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 ${
        appointment.status === "CANCELLED"
          ? "border-l-stone-400 bg-stone-100/80 text-stone-500 hover:bg-stone-100"
          : appointment.status === "DONE"
            ? "border-l-emerald-500 bg-emerald-50/80 text-emerald-950 hover:bg-emerald-100"
            : appointment.priority === "HIGH"
              ? "border-l-rose-500 bg-rose-50/80 text-rose-950 hover:bg-rose-100"
              : "border-l-[#b7c6d4] bg-[#f1f5f8] text-slate-800 hover:bg-[#e6eef3]"
      } ${compact ? "py-1.5" : ""}`}
      aria-label={`Edit appointment for ${appointment.customerName} at ${appointment.time}`}
    >
      <span className="flex items-center justify-between gap-1">
        <span className="truncate text-[11px] font-bold">{appointmentTime(appointment.time)}</span>
        {appointment.priority === "HIGH" && <span className="shrink-0 rounded bg-rose-200/70 px-1 text-[8px] font-extrabold tracking-wide text-rose-800">HIGH</span>}
      </span>
      <span className="mt-0.5 block truncate text-xs font-semibold">{appointment.customerName}</span>
      <span className="mt-0.5 block truncate text-[10px] text-slate-600">{appointment.vehicleInfo} · {appointment.serviceType}</span>
    </button>
  );

  const AppointmentActions = ({ appointment }: { appointment: Appointment }) => (
    <div className="flex items-center justify-end gap-1">
      {appointment.status === "DONE" && (
        <Button type="button" variant="outline" size="sm" aria-label={`Create job card for ${appointment.customerName}`} className="h-8 gap-1 border-emerald-200 px-2 text-xs text-emerald-800 hover:bg-emerald-50" onClick={() => createJobCardFromAppointment(appointment)}>
          <Plus className="h-3.5 w-3.5" /><span className="hidden sm:inline">Job card</span>
        </Button>
      )}
      {appointment.status === "SCHEDULED" && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="outline" size="sm" className="h-8 border-border px-2 text-xs">Actions</Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44">
            <DropdownMenuItem onClick={() => openReschedule(appointment)} className="cursor-pointer gap-2"><CalendarClock className="h-4 w-4" />Reschedule / edit</DropdownMenuItem>
            <DropdownMenuItem onClick={() => setAppointmentStatus(appointment, "DONE")} className="cursor-pointer gap-2 text-emerald-700 focus:text-emerald-700"><CheckCircle2 className="h-4 w-4" />Mark complete</DropdownMenuItem>
            <DropdownMenuItem onClick={() => openCancelPrompt(appointment)} className="cursor-pointer gap-2 text-rose-700 focus:text-rose-700"><XCircle className="h-4 w-4" />Cancel booking</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      <Button type="button" variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:bg-rose-50 hover:text-rose-700" aria-label={`Delete appointment for ${appointment.customerName}`} onClick={() => setAppointmentToDelete(appointment)}>
        <Trash2 className="h-4 w-4" />
      </Button>
    </div>
  );

  return (
    <Layout>
      <main className="mx-auto w-full max-w-[1600px] space-y-5 pb-8">
        <header className="flex flex-col justify-between gap-4 border-b border-border/80 pb-5 sm:flex-row sm:items-end">
          <div>
            <div className="mb-2 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[.18em] text-primary">
              <span className="h-2 w-2 rounded-sm bg-primary" /> Workshop planning
            </div>
            <h1 className="text-3xl font-bold tracking-tight sm:text-[34px]">Appointments</h1>
            <p className="mt-1 text-sm text-muted-foreground">A clear view of what’s coming into the workshop.</p>
          </div>
          <Dialog open={isFormOpen} onOpenChange={(open) => {
            setIsFormOpen(open);
            if (!open) resetForm();
          }}>
            <DialogTrigger asChild>
              <Button onClick={openNewAppointment} className="h-11 gap-2 self-start rounded-lg bg-primary px-5 font-semibold text-primary-foreground shadow-sm hover:bg-primary/90 sm:self-auto">
                <Plus className="h-4 w-4" /> Book appointment
              </Button>
            </DialogTrigger>
            <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-[620px]">
              <DialogHeader className="border-b border-border pb-4">
                <p className="text-[10px] font-bold uppercase tracking-[.18em] text-primary">{editingAppointment ? "Update booking" : "New workshop booking"}</p>
                <DialogTitle className="text-2xl">{editingAppointment ? "Reschedule appointment" : "Book an appointment"}</DialogTitle>
              </DialogHeader>
              <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5 pt-1">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <FormField control={form.control} name="customerName" render={({ field }) => (
                      <FormItem><FormLabel>Customer name *</FormLabel><FormControl><Input placeholder="Customer name" {...field} /></FormControl><FormMessage /></FormItem>
                    )} />
                    <FormField control={form.control} name="phone" render={({ field }) => (
                      <FormItem><FormLabel>Phone number *</FormLabel><FormControl><Input placeholder="10-digit mobile number" {...field} type="text" inputMode="numeric" pattern="[0-9]*" onChange={(event) => field.onChange(event.target.value.replace(/\D/g, "").slice(0, 10))} /></FormControl><FormMessage /></FormItem>
                    )} />
                    <FormField control={form.control} name="vehicleInfo" render={({ field }) => (
                      <FormItem><FormLabel>Vehicle *</FormLabel><FormControl><Input placeholder="Make and model" {...field} /></FormControl><FormMessage /></FormItem>
                    )} />
                    <FormField control={form.control} name="serviceType" render={({ field }) => (
                      <FormItem><FormLabel>Service *</FormLabel><FormControl><Input placeholder="Service required" {...field} /></FormControl><FormMessage /></FormItem>
                    )} />
                    <FormField control={form.control} name="date" render={({ field }) => (
                      <FormItem><FormLabel>Date *</FormLabel><FormControl><Input type="date" {...field} /></FormControl><FormMessage /></FormItem>
                    )} />
                    <FormField control={form.control} name="time" render={({ field }) => (
                      <FormItem><FormLabel>Time *</FormLabel><FormControl><Input type="time" {...field} /></FormControl><FormMessage /></FormItem>
                    )} />
                    <FormField control={form.control} name="priority" render={({ field }) => (
                      <FormItem className="sm:col-span-2"><FormLabel>Priority *</FormLabel><Select onValueChange={field.onChange} value={field.value}><FormControl><SelectTrigger><SelectValue placeholder="Choose priority" /></SelectTrigger></FormControl><SelectContent><SelectItem value="HIGH">High — urgent attention</SelectItem><SelectItem value="MEDIUM">Medium — standard</SelectItem><SelectItem value="LOW">Low — flexible timing</SelectItem></SelectContent></Select><FormMessage /></FormItem>
                    )} />
                  </div>
                  <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row">
                    <Button type="button" variant="outline" className="sm:flex-1" onClick={() => setIsFormOpen(false)}>Cancel</Button>
                    <Button type="submit" className="sm:flex-1" disabled={createMutation.isPending || updateMutation.isPending}>
                      {createMutation.isPending || updateMutation.isPending ? "Saving…" : editingAppointment ? "Save changes" : "Confirm booking"}
                    </Button>
                  </div>
                </form>
              </Form>
            </DialogContent>
          </Dialog>
        </header>

        <section aria-label="Appointment overview" className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="flex items-center gap-3 rounded-lg border border-border bg-card px-4 py-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-md bg-primary/10 text-primary"><CalendarDays className="h-5 w-5" /></span>
            <div><p className="text-[10px] font-bold uppercase tracking-[.14em] text-muted-foreground">All bookings</p><p className="font-display text-2xl font-bold leading-tight">{counts.total}</p></div>
          </div>
          <div className="flex items-center gap-3 rounded-lg border border-border bg-card px-4 py-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-md bg-sky-50 text-sky-700"><CalendarClock className="h-5 w-5" /></span>
            <div><p className="text-[10px] font-bold uppercase tracking-[.14em] text-muted-foreground">Scheduled</p><p className="font-display text-2xl font-bold leading-tight">{counts.scheduled}</p></div>
          </div>
          <div className="flex items-center gap-3 rounded-lg border border-border bg-card px-4 py-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-md bg-amber-50 text-amber-700"><Clock className="h-5 w-5" /></span>
            <div><p className="text-[10px] font-bold uppercase tracking-[.14em] text-muted-foreground">Due today</p><p className="font-display text-2xl font-bold leading-tight">{counts.today}</p></div>
          </div>
        </section>

        <section className="overflow-hidden rounded-xl border border-border bg-card shadow-[0_4px_18px_rgba(39,54,67,.04)]">
          <div className="flex flex-col gap-4 border-b border-border bg-[#f8fafb] p-4 lg:p-5">
            <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                {view === "LIST" ? (
                  <h2 className="min-w-0 text-xl font-bold">All appointments</h2>
                ) : (
                  <>
                    <div className="flex items-center gap-2">
                      <Button variant="outline" size="icon" className="h-9 w-9" aria-label="Previous period" onClick={() => navigateCalendar(-1)}><ChevronLeft className="h-4 w-4" /></Button>
                      <Button variant="outline" size="icon" className="h-9 w-9" aria-label="Next period" onClick={() => navigateCalendar(1)}><ChevronRight className="h-4 w-4" /></Button>
                      <Button variant="outline" className="h-9 px-3 text-xs font-semibold" onClick={goToToday}>Today</Button>
                    </div>
                    <h2 className="min-w-0 text-xl font-bold sm:ml-1">{periodLabel}</h2>
                  </>
                )}
              </div>
              <div className="inline-flex w-fit rounded-lg border border-border bg-white p-1" role="tablist" aria-label="Calendar view">
                {([
                  ["WEEK", "Week", CalendarRange],
                  ["MONTH", "Month", LayoutGrid],
                  ["LIST", "List", ListFilter],
                ] as const).map(([key, label, Icon]) => (
                  <button key={key} type="button" role="tab" aria-selected={view === key} onClick={() => setView(key)} className={`inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold transition-colors sm:px-3 ${view === key ? "bg-[#253541] text-white shadow-sm" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}>
                    <Icon className="h-3.5 w-3.5" />{label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-[minmax(260px,1.4fr)_repeat(3,minmax(140px,.7fr)]">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input aria-label="Search appointments" placeholder="Search customer, phone, vehicle or service" className="h-10 border-border bg-white pl-9" value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} />
              </div>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="h-10 border-border bg-white"><SelectValue placeholder="Any status" /></SelectTrigger>
                <SelectContent><SelectItem value="ALL">All statuses</SelectItem><SelectItem value="SCHEDULED">Scheduled</SelectItem><SelectItem value="DONE">Completed</SelectItem><SelectItem value="CANCELLED">Cancelled</SelectItem></SelectContent>
              </Select>
              <Select value={priorityFilter} onValueChange={setPriorityFilter}>
                <SelectTrigger className="h-10 border-border bg-white"><SelectValue placeholder="Any priority" /></SelectTrigger>
                <SelectContent><SelectItem value="ALL">All priorities</SelectItem><SelectItem value="HIGH">High priority</SelectItem><SelectItem value="MEDIUM">Medium priority</SelectItem><SelectItem value="LOW">Low priority</SelectItem></SelectContent>
              </Select>
              <Select value={sortOrder} onValueChange={(value: "OLDEST" | "NEWEST") => setSortOrder(value)}>
                <SelectTrigger className="h-10 border-border bg-white"><SelectValue placeholder="Sort by date" /></SelectTrigger>
                <SelectContent><SelectItem value="OLDEST">Oldest first</SelectItem><SelectItem value="NEWEST">Newest first</SelectItem></SelectContent>
              </Select>
            </div>
          </div>

          {isLoading ? (
            <div className="space-y-3 p-5" aria-label="Loading appointments">
              <div className="h-8 w-1/3 animate-pulse rounded bg-muted" />
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {[0, 1, 2, 3].map((item) => <div key={item} className="h-32 animate-pulse rounded-lg border border-border bg-muted/40" />)}
              </div>
            </div>
          ) : isError ? (
            <div className="flex flex-col items-center justify-center px-5 py-16 text-center">
              <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-700"><RefreshCw className="h-5 w-5" /></span>
              <h3 className="text-lg font-bold">Schedule unavailable</h3>
              <p className="mt-1 max-w-sm text-sm text-muted-foreground">We couldn’t load the appointment list. Check your connection and try again.</p>
              <Button variant="outline" className="mt-4 gap-2" onClick={() => refetch()}><RefreshCw className="h-4 w-4" />Retry</Button>
            </div>
          ) : view === "LIST" ? (
            filteredAppointments.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-5 py-16 text-center">
                <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary"><CalendarDays className="h-5 w-5" /></span>
                <h3 className="text-lg font-bold">{appointments.length ? "No bookings match these filters" : "Your schedule is open"}</h3>
                <p className="mt-1 max-w-sm text-sm text-muted-foreground">{appointments.length ? "Try another search or clear a filter to see more appointments." : "Book the first visit and keep the workshop moving."}</p>
                {appointments.length === 0 && <Button className="mt-4 gap-2" onClick={openNewAppointment}><Plus className="h-4 w-4" />Book appointment</Button>}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-[#f6f8f9] hover:bg-[#f6f8f9]">
                      <TableHead className="pl-5 text-[10px] font-bold uppercase tracking-[.12em]">Appointment</TableHead>
                      <TableHead className="text-[10px] font-bold uppercase tracking-[.12em]">Customer</TableHead>
                      <TableHead className="text-[10px] font-bold uppercase tracking-[.12em]">Vehicle / service</TableHead>
                      <TableHead className="text-[10px] font-bold uppercase tracking-[.12em]">Priority</TableHead>
                      <TableHead className="text-[10px] font-bold uppercase tracking-[.12em]">Status</TableHead>
                      <TableHead className="pr-5 text-right text-[10px] font-bold uppercase tracking-[.12em]">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredAppointments.map((appointment) => (
                      <TableRow key={appointment.id} className="group">
                        <TableCell className="min-w-[145px] pl-5">
                          <p className="font-semibold">{format(appointmentDate(appointment.date), "EEE, MMM d, yyyy")}</p>
                          <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground"><Clock className="h-3 w-3" />{appointmentTime(appointment.time)}</p>
                        </TableCell>
                        <TableCell className="min-w-[165px]">
                          <p className="font-semibold">{appointment.customerName}</p>
                          <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground"><Phone className="h-3 w-3" />{appointment.phone}</p>
                        </TableCell>
                        <TableCell className="min-w-[180px]">
                          <p className="flex items-center gap-1.5 font-medium"><CarFront className="h-3.5 w-3.5 text-muted-foreground" />{appointment.vehicleInfo}</p>
                          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground"><Wrench className="h-3 w-3" />{appointment.serviceType}</p>
                        </TableCell>
                        <TableCell>{getPriorityBadge(appointment.priority)}</TableCell>
                        <TableCell>{getStatusBadge(appointment.status, appointment.cancelReason)}</TableCell>
                        <TableCell className="pr-5"><AppointmentActions appointment={appointment} /></TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )
          ) : filteredAppointments.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-5 py-14 text-center">
              <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary"><CalendarDays className="h-5 w-5" /></span>
              <h3 className="text-lg font-bold">{appointments.length ? "No bookings in this view" : "Your schedule is open"}</h3>
              <p className="mt-1 max-w-sm text-sm text-muted-foreground">{appointments.length ? "There are no appointments matching your filters in this period." : "Start by adding a customer visit to the workshop calendar."}</p>
              {appointments.length === 0 && <Button className="mt-4 gap-2" onClick={openNewAppointment}><Plus className="h-4 w-4" />Book appointment</Button>}
            </div>
          ) : view === "WEEK" ? (
            <div className="overflow-x-auto">
              <div className="min-w-[980px]">
                <div className="grid grid-cols-7 border-b border-border bg-[#fbfcfc]">
                  {rangeDays.map((day) => (
                    <div key={day.toISOString()} className={`border-r border-border px-3 py-3 last:border-r-0 ${isToday(day) ? "bg-primary/[.045]" : ""}`}>
                      <p className="text-[10px] font-bold uppercase tracking-[.14em] text-muted-foreground">{format(day, "EEE")}</p>
                      <p className={`mt-1 inline-flex h-8 min-w-8 items-center justify-center rounded-full text-lg font-bold ${isToday(day) ? "bg-primary text-white" : ""}`}>{format(day, "d")}</p>
                    </div>
                  ))}
                </div>
                <div className="grid min-h-[300px] grid-cols-7">
                  {rangeDays.map((day) => {
                    const items = dayAppointments(day);
                    return (
                      <div key={day.toISOString()} className={`min-w-0 border-r border-border p-2 last:border-r-0 ${isToday(day) ? "bg-primary/[.025]" : ""}`}>
                        <div className="space-y-2">
                          {items.map((appointment) => <AppointmentEvent key={appointment.id} appointment={appointment} />)}
                          {items.length === 0 && <button type="button" onClick={() => openNewAppointmentForDate(format(day, "yyyy-MM-dd"))} className="flex min-h-16 w-full items-center justify-center rounded-md border border-dashed border-transparent text-xs text-muted-foreground/50 transition-colors hover:border-border hover:bg-white hover:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40" aria-label={`Book appointment for ${format(day, "EEEE, MMMM d")}`}>+ Add booking</button>}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <div className="min-w-[760px]">
                <div className="grid grid-cols-7 border-b border-border bg-[#fbfcfc]">
                  {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => <div key={day} className="border-r border-border px-2 py-2.5 text-center text-[10px] font-bold uppercase tracking-[.12em] text-muted-foreground last:border-r-0">{day}</div>)}
                </div>
                <div className="grid grid-cols-7">
                  {rangeDays.map((day) => {
                    const items = dayAppointments(day);
                    return (
                      <div key={day.toISOString()} className={`min-h-[128px] border-b border-r border-border p-1.5 last:border-r-0 sm:min-h-[148px] sm:p-2 ${!isSameMonth(day, anchorDate) ? "bg-[#fafbfb] text-muted-foreground/60" : ""} ${isToday(day) ? "bg-primary/[.035]" : ""}`}>
                        <div className="mb-1 flex items-center justify-between">
                          <span className={`inline-flex h-7 min-w-7 items-center justify-center rounded-full px-1 text-xs font-semibold ${isToday(day) ? "bg-primary text-white" : ""}`}>{format(day, "d")}</span>
                          {items.length > 0 && <span className="text-[9px] font-medium text-muted-foreground">{items.length}</span>}
                        </div>
                        <div className="space-y-1">
                          {items.slice(0, 3).map((appointment) => <AppointmentEvent key={appointment.id} appointment={appointment} compact />)}
                          {items.length > 3 && <button type="button" className="px-1 text-[10px] font-semibold text-primary hover:underline" onClick={() => { setAnchorDate(day); setView("WEEK"); }}>+{items.length - 3} more</button>}
                          {items.length === 0 && <button type="button" aria-label={`Book appointment for ${format(day, "MMMM d")}`} onClick={() => openNewAppointmentForDate(format(day, "yyyy-MM-dd"))} className="mt-1 w-full rounded py-2 text-[10px] text-transparent hover:bg-white hover:text-muted-foreground focus-visible:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40">+ Add</button>}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
          {!isLoading && !isError && view !== "LIST" && filteredAppointments.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-border bg-[#fbfcfc] px-4 py-3 text-[10px] font-medium text-muted-foreground">
              <span className="font-bold uppercase tracking-[.13em] text-foreground">Key</span>
              <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-[#b7c6d4]" />Scheduled</span>
              <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-rose-500" />High priority</span>
              <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />Completed</span>
              <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-stone-400" />Cancelled</span>
              <span className="ml-auto">Select a booking to edit or reschedule</span>
            </div>
          )}
          {view === "LIST" && !isLoading && !isError && filteredAppointments.length > 0 && (
            <div className="border-t border-border bg-[#fbfcfc] px-5 py-3 text-xs text-muted-foreground">{filteredAppointments.length} {filteredAppointments.length === 1 ? "appointment" : "appointments"} shown</div>
          )}
        </section>
      </main>

      <ConfirmActionDialog
        open={!!appointmentToDelete}
        onOpenChange={(open) => !open && setAppointmentToDelete(null)}
        title="Delete appointment?"
        description={appointmentToDelete ? `This will permanently remove ${appointmentToDelete.customerName}’s appointment from the schedule.` : "This appointment will be permanently removed."}
        onConfirm={() => {
          if (appointmentToDelete?.id) {
            deleteMutation.mutate(appointmentToDelete.id);
            setAppointmentToDelete(null);
          }
        }}
        isPending={deleteMutation.isPending}
      />
    </Layout>
  );
}
