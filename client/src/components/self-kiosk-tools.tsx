import { useMemo, useState, type ReactNode } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  addDays,
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  isToday,
  parseISO,
  startOfMonth,
  startOfWeek,
  subMonths,
} from "date-fns";
import {
  AlertCircle,
  ArrowLeft,
  CalendarDays,
  CalendarRange,
  Car,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  LayoutGrid,
  Loader2,
  ListFilter,
  Pencil,
  Phone,
  Plus,
  Search,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { api } from "@shared/routes";
import {
  Appointment,
  InsertAppointment,
  WarrantyFollowUp,
} from "@shared/schema";
import { apiRequest, queryClient } from "@/lib/queryClient";
import {
  getWarrantyCheckupUrgency,
  getWarrantyCheckupWindow,
} from "@/lib/warranty-checkup";
import { useToast } from "@/hooks/use-toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

type KioskWarrantyItem = {
  invoiceId: string;
  itemId: string;
  jobCardId: string;
  invoiceNo: string;
  business: string;
  customerName: string;
  customerPhone: string;
  vehicleInfo: string;
  licensePlate: string;
  invoiceDate: string;
  serviceDate: string;
  itemName: string;
  itemType: "Service" | "PPF";
  warrantyPeriod: string;
  ppfInspectionOnly?: boolean;
};

function localDateValue(date = new Date()) {
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60_000).toISOString().slice(0, 10);
}

function safeFormatDate(value: string | Date | undefined, pattern = "dd MMM yyyy") {
  if (!value) return "—";
  try {
    return format(value instanceof Date ? value : parseISO(value), pattern);
  } catch {
    return value instanceof Date ? value.toLocaleDateString() : value;
  }
}

function appointmentDate(value: string) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split("-").map(Number);
    return new Date(year, month - 1, day);
  }
  return parseISO(value);
}

const kioskWeekOptions = { weekStartsOn: 1 as const };
type KioskAppointmentView = "WEEK" | "MONTH" | "LIST";

function KioskHeader({
  title,
  description,
  onBack,
  icon: Icon,
}: {
  title: string;
  description: string;
  onBack: () => void;
  icon: typeof CalendarDays;
}) {
  return (
    <header className="mb-5 flex flex-col gap-4 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3">
        <Button variant="outline" size="icon" onClick={onBack} aria-label="Back to kiosk home">
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-600">
          <Icon className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-xl font-semibold text-slate-950 sm:text-2xl">{title}</h1>
          <p className="mt-1 text-sm text-slate-500">{description}</p>
        </div>
      </div>
      <Button variant="outline" onClick={onBack} className="sm:self-center">
        Kiosk home
      </Button>
    </header>
  );
}

function kioskFrame(children: ReactNode, header: ReactNode) {
  return (
    <main className="kiosk-frame min-h-[100dvh] bg-[#f7f8fa] px-4 py-4 text-slate-900 sm:px-6 sm:py-6">
      <div className="mx-auto w-full max-w-5xl">
        {header}
        {children}
      </div>
    </main>
  );
}

const newAppointmentDraft = (): InsertAppointment => ({
  customerName: "",
  phone: "",
  vehicleInfo: "",
  serviceType: "",
  date: localDateValue(),
  time: "10:00",
  priority: "MEDIUM",
});

export function SelfKioskAppointments({ onBack }: { onBack: () => void }) {
  const { toast } = useToast();
  const [search, setSearch] = useState("");
  const [activeTab, setActiveTab] = useState<"APPOINTMENTS" | "COMPLETED">("APPOINTMENTS");
  const [view, setView] = useState<KioskAppointmentView>("LIST");
  const [anchorDate, setAnchorDate] = useState(new Date());
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Appointment | null>(null);
  const [draft, setDraft] = useState<InsertAppointment>(newAppointmentDraft);
  const { data: appointments = [], isLoading, isError } = useQuery<Appointment[]>({
    queryKey: [api.appointments.list.path],
  });

  const saveAppointment = useMutation({
    mutationFn: async ({ id, data }: { id?: string; data: InsertAppointment }) => {
      const response = await apiRequest(
        id ? "PATCH" : api.appointments.create.method,
        id ? `/api/appointments/${id}` : api.appointments.create.path,
        data,
      );
      return response.json();
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: [api.appointments.list.path] }),
        queryClient.invalidateQueries({ queryKey: [api.dashboard.get.path] }),
      ]);
      setShowForm(false);
      setEditing(null);
      setDraft(newAppointmentDraft());
      toast({ title: editing ? "Appointment updated" : "Appointment booked" });
    },
    onError: (error: Error) => toast({
      title: "Could not save appointment",
      description: error.message || "Check the details and try again.",
      variant: "destructive",
    }),
  });

  const updateStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: "DONE" | "CANCELLED" }) => {
      const response = await apiRequest("PATCH", `/api/appointments/${id}`, { status });
      return response.json();
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: [api.appointments.list.path] }),
        queryClient.invalidateQueries({ queryKey: [api.dashboard.get.path] }),
      ]);
      toast({ title: "Appointment status updated" });
    },
    onError: (error: Error) => toast({
      title: "Could not update appointment",
      description: error.message,
      variant: "destructive",
    }),
  });

  const searchedAppointments = useMemo(() => {
    const query = search.trim().toLowerCase();
    return [...appointments]
      .filter((appointment) => !query || [
        appointment.customerName,
        appointment.phone,
        appointment.vehicleInfo,
        appointment.serviceType,
      ].some((value) => String(value || "").toLowerCase().includes(query)))
      .sort((a, b) => new Date(`${a.date}T${a.time}`).getTime() - new Date(`${b.date}T${b.time}`).getTime());
  }, [appointments, search]);

  const tabAppointments = useMemo(
    () => searchedAppointments.filter((appointment) =>
      activeTab === "COMPLETED" ? appointment.status === "DONE" : appointment.status !== "DONE",
    ),
    [activeTab, searchedAppointments],
  );
  const calendarDays = view === "MONTH"
    ? eachDayOfInterval({
      start: startOfWeek(startOfMonth(anchorDate), kioskWeekOptions),
      end: endOfWeek(endOfMonth(anchorDate), kioskWeekOptions),
    })
    : Array.from({ length: 7 }, (_, index) => addDays(startOfWeek(anchorDate, kioskWeekOptions), index));
  const periodLabel = view === "MONTH"
    ? format(anchorDate, "MMMM yyyy")
    : (() => {
      const start = startOfWeek(anchorDate, kioskWeekOptions);
      const end = addDays(start, 6);
      return format(start, "MMM d") + (start.getMonth() === end.getMonth()
        ? ` – ${format(end, "d, yyyy")}`
        : ` – ${format(end, "MMM d, yyyy")}`);
    })();
  const navigateCalendar = (direction: -1 | 1) => {
    setAnchorDate((current) => view === "MONTH"
      ? (direction < 0 ? subMonths(current, 1) : addMonths(current, 1))
      : addDays(current, direction * 7));
  };
  const appointmentsForDay = (day: Date) => tabAppointments
    .filter((appointment) => {
      try {
        const date = appointmentDate(appointment.date);
        return !Number.isNaN(date.getTime())
          && date.getFullYear() === day.getFullYear()
          && date.getMonth() === day.getMonth()
          && date.getDate() === day.getDate();
      } catch {
        return false;
      }
    })
    .sort((a, b) => a.time.localeCompare(b.time));
  const visibleCalendarAppointmentCount = calendarDays.reduce(
    (count, day) => count + appointmentsForDay(day).length,
    0,
  );

  const scheduledCount = appointments.filter((appointment) => appointment.status === "SCHEDULED").length;
  const todayCount = appointments.filter(
    (appointment) => appointment.status === "SCHEDULED" && appointment.date.slice(0, 10) === localDateValue(),
  ).length;

  const openNewForm = () => {
    setEditing(null);
    setDraft(newAppointmentDraft());
    setShowForm(true);
  };

  const openEditForm = (appointment: Appointment) => {
    setEditing(appointment);
    setDraft({
      customerName: appointment.customerName,
      phone: appointment.phone,
      vehicleInfo: appointment.vehicleInfo,
      serviceType: appointment.serviceType,
      date: appointment.date.slice(0, 10),
      time: appointment.time,
      priority: appointment.priority,
    });
    setShowForm(true);
  };

  const submitAppointment = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = {
      ...draft,
      customerName: draft.customerName.trim(),
      phone: draft.phone.trim(),
      vehicleInfo: draft.vehicleInfo.trim(),
      serviceType: draft.serviceType.trim(),
    };
    if (!data.customerName || !/^\d{10}$/.test(data.phone) || !data.vehicleInfo || !data.serviceType || !data.date || !data.time) {
      toast({
        title: "Complete the appointment details",
        description: "Enter a name, 10-digit phone, vehicle, service, date, and time.",
        variant: "destructive",
      });
      return;
    }
    saveAppointment.mutate({ id: editing?.id, data });
  };

  return kioskFrame(
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Card><CardContent className="p-4"><p className="text-xs font-medium uppercase text-slate-500">Scheduled</p><p className="mt-1 text-2xl font-bold">{scheduledCount}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs font-medium uppercase text-slate-500">Today</p><p className="mt-1 text-2xl font-bold text-red-600">{todayCount}</p></CardContent></Card>
        <Button onClick={openNewForm} size="lg" className="col-span-2 h-full min-h-16 bg-red-600 text-base hover:bg-red-700 sm:col-span-1">
          <Plus className="mr-2 h-5 w-5" /> Book appointment
        </Button>
      </div>

      {showForm && (
        <Card className="border-red-100 shadow-sm">
          <CardHeader className="pb-3">
            <CardTitle className="text-lg">{editing ? "Reschedule appointment" : "Book an appointment"}</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={submitAppointment} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="text-sm font-medium" htmlFor="kiosk-appointment-name">Customer name</label>
                  <Input id="kiosk-appointment-name" autoComplete="name" value={draft.customerName} onChange={(event) => setDraft({ ...draft, customerName: event.target.value })} required />
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium" htmlFor="kiosk-appointment-phone">10-digit phone</label>
                  <Input id="kiosk-appointment-phone" inputMode="numeric" maxLength={10} value={draft.phone} onChange={(event) => setDraft({ ...draft, phone: event.target.value.replace(/\D/g, "").slice(0, 10) })} required />
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium" htmlFor="kiosk-appointment-vehicle">Vehicle details</label>
                  <Input id="kiosk-appointment-vehicle" placeholder="Make, model, or registration" value={draft.vehicleInfo} onChange={(event) => setDraft({ ...draft, vehicleInfo: event.target.value })} required />
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium" htmlFor="kiosk-appointment-service">Service requested</label>
                  <Input id="kiosk-appointment-service" placeholder="For example, PPF inspection" value={draft.serviceType} onChange={(event) => setDraft({ ...draft, serviceType: event.target.value })} required />
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium" htmlFor="kiosk-appointment-date">Date</label>
                  <Input id="kiosk-appointment-date" type="date" value={draft.date.slice(0, 10)} onChange={(event) => setDraft({ ...draft, date: event.target.value })} required />
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium" htmlFor="kiosk-appointment-time">Time</label>
                  <Input id="kiosk-appointment-time" type="time" value={draft.time} onChange={(event) => setDraft({ ...draft, time: event.target.value })} required />
                </div>
              </div>
              <div className="space-y-1.5 sm:max-w-xs">
                <label className="text-sm font-medium" htmlFor="kiosk-appointment-priority">Priority</label>
                <select id="kiosk-appointment-priority" value={draft.priority} onChange={(event) => setDraft({ ...draft, priority: event.target.value as InsertAppointment["priority"] })} className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm">
                  <option value="LOW">Low</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="HIGH">High</option>
                </select>
              </div>
              <div className="flex flex-col-reverse gap-2 border-t pt-4 sm:flex-row sm:justify-end">
                <Button type="button" variant="outline" onClick={() => { setShowForm(false); setEditing(null); }}>
                  Close
                </Button>
                <Button type="submit" disabled={saveAppointment.isPending} className="bg-red-600 hover:bg-red-700">
                  {saveAppointment.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  {editing ? "Save changes" : "Confirm appointment"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <section className="space-y-4" aria-label="Appointment list and calendar">
        <div className="space-y-4">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div>
              <CardTitle className="text-lg">{activeTab === "COMPLETED" ? "Completed appointments" : "Appointments"}</CardTitle>
              <p className="mt-1 text-sm text-slate-500">Bookings made here also appear in the main Appointments module.</p>
            </div>
            <div className="relative w-full md:max-w-sm">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input aria-label="Search appointments" placeholder="Search name, phone, vehicle, or service" className="h-11 pl-9" value={search} onChange={(event) => setSearch(event.target.value)} />
            </div>
          </div>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="grid grid-cols-2 gap-2" role="tablist" aria-label="Appointment status">
              {([
                ["APPOINTMENTS", "Appointments", appointments.filter((appointment) => appointment.status !== "DONE").length],
                ["COMPLETED", "Completed", appointments.filter((appointment) => appointment.status === "DONE").length],
              ] as const).map(([key, label, count]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === key}
                  onClick={() => setActiveTab(key)}
                  className={`min-h-11 rounded-lg border px-4 text-sm font-semibold transition-colors ${
                    activeTab === key
                      ? "border-red-600 bg-red-600 text-white shadow-sm"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {label} <span className={activeTab === key ? "ml-1 text-red-100" : "ml-1 text-slate-500"}>{count}</span>
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {view !== "LIST" && (
                <>
                  <Button variant="outline" size="icon" className="h-11 w-11" aria-label="Previous period" onClick={() => navigateCalendar(-1)}>
                    <ChevronLeft className="h-5 w-5" />
                  </Button>
                  <Button variant="outline" className="h-11 px-4" onClick={() => setAnchorDate(new Date())}>Today</Button>
                  <Button variant="outline" size="icon" className="h-11 w-11" aria-label="Next period" onClick={() => navigateCalendar(1)}>
                    <ChevronRight className="h-5 w-5" />
                  </Button>
                  <span className="min-w-40 flex-1 text-center text-sm font-semibold text-slate-700 sm:flex-none">{periodLabel}</span>
                </>
              )}
              <div className="grid min-h-11 grid-cols-3 rounded-lg border border-slate-200 bg-white p-1" role="tablist" aria-label="Appointment view">
                {([
                  ["LIST", "List", ListFilter],
                  ["WEEK", "Week", CalendarRange],
                  ["MONTH", "Month", LayoutGrid],
                ] as const).map(([key, label, Icon]) => (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={view === key}
                    onClick={() => setView(key)}
                    className={`inline-flex min-h-9 items-center justify-center gap-1.5 rounded-md px-3 text-xs font-semibold ${
                      view === key ? "bg-slate-800 text-white" : "text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    <Icon className="h-4 w-4" />{label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
        <div className="space-y-3">
          {isLoading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-slate-500"><Loader2 className="h-5 w-5 animate-spin" /> Loading appointments…</div>
          ) : isError ? (
            <div className="rounded-lg bg-red-50 p-4 text-sm text-red-700">Appointments could not be loaded. Refresh and try again.</div>
          ) : view === "LIST" && tabAppointments.length === 0 ? (
            <div className="rounded-lg border border-dashed p-8 text-center">
              <CalendarDays className="mx-auto h-8 w-8 text-slate-400" />
              <p className="mt-2 font-medium">{search ? "No matching appointments" : activeTab === "COMPLETED" ? "No completed appointments" : "No appointments yet"}</p>
              <p className="mt-1 text-sm text-slate-500">{activeTab === "COMPLETED" ? "Appointments marked Done will appear here." : "Book one above and it will be visible to the whole team."}</p>
            </div>
          ) : view === "LIST" ? tabAppointments.map((appointment) => (
            <article key={appointment.id} className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold text-slate-900">{appointment.customerName}</h3>
                    <Badge variant={appointment.status === "DONE" ? "default" : appointment.status === "CANCELLED" ? "destructive" : "secondary"}>
                      {appointment.status}
                    </Badge>
                    <Badge variant="outline">{appointment.priority}</Badge>
                  </div>
                  <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm text-slate-600">
                    <span className="inline-flex items-center gap-1.5"><Phone className="h-4 w-4" />{appointment.phone}</span>
                    <span className="inline-flex items-center gap-1.5"><Car className="h-4 w-4" />{appointment.vehicleInfo}</span>
                    <span className="inline-flex items-center gap-1.5"><CalendarDays className="h-4 w-4" />{safeFormatDate(appointment.date)}</span>
                    <span className="inline-flex items-center gap-1.5"><Clock className="h-4 w-4" />{appointment.time}</span>
                  </div>
                  <p className="text-sm"><span className="font-medium text-slate-500">Service:</span> {appointment.serviceType}</p>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  {appointment.status === "SCHEDULED" && (
                    <>
                      <Button variant="outline" size="sm" onClick={() => openEditForm(appointment)}>
                        <Pencil className="mr-1.5 h-4 w-4" /> Reschedule
                      </Button>
                      <Button size="sm" onClick={() => appointment.id && updateStatus.mutate({ id: appointment.id, status: "DONE" })} disabled={updateStatus.isPending}>
                        <CheckCircle2 className="mr-1.5 h-4 w-4" /> Done
                      </Button>
                      <Button variant="ghost" size="sm" className="text-red-600 hover:text-red-700" onClick={() => appointment.id && updateStatus.mutate({ id: appointment.id, status: "CANCELLED" })} disabled={updateStatus.isPending}>
                        <XCircle className="mr-1.5 h-4 w-4" /> Cancel
                      </Button>
                    </>
                  )}
                </div>
              </div>
            </article>
          )) : (
            <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
              <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50">
                {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => (
                  <div key={day} className="px-1 py-2 text-center text-[10px] font-bold uppercase tracking-wide text-slate-500 sm:px-2 sm:text-xs">
                    <span className="sm:hidden">{day.slice(0, 1)}</span><span className="hidden sm:inline">{day}</span>
                  </div>
                ))}
              </div>
              <div className={`grid grid-cols-7 ${view === "WEEK" ? "grid-rows-1" : ""}`}>
                {calendarDays.map((day) => {
                  const dayItems = appointmentsForDay(day);
                  return (
                    <section
                      key={day.toISOString()}
                      aria-label={format(day, "EEEE, MMMM d")}
                      className={`min-w-0 border-b border-r border-slate-100 p-1 sm:p-2 ${
                        view === "WEEK" ? "min-h-36 sm:min-h-48" : "min-h-24 sm:min-h-32"
                      } ${!isSameMonth(day, anchorDate) && view === "MONTH" ? "bg-slate-50/70" : "bg-white"}`}
                    >
                      <div className={`mb-1 flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold ${
                        isToday(day) ? "bg-red-600 text-white" : isSameMonth(day, anchorDate) || view === "WEEK" ? "text-slate-700" : "text-slate-400"
                      }`}>
                        {format(day, "d")}
                      </div>
                      <div className="space-y-1">
                        {dayItems.slice(0, view === "MONTH" ? 2 : 5).map((appointment) => (
                          (() => {
                            const eventClassName = `block w-full truncate rounded border-l-2 px-1 py-1 text-left text-[9px] leading-tight sm:px-1.5 sm:text-[11px] ${
                              appointment.status === "CANCELLED"
                                ? "border-l-slate-400 bg-slate-100 text-slate-500"
                                : appointment.status === "DONE"
                                  ? "border-l-emerald-500 bg-emerald-50 text-emerald-900"
                                  : appointment.priority === "HIGH"
                                    ? "border-l-red-500 bg-red-50 text-red-900"
                                    : "border-l-sky-500 bg-sky-50 text-sky-900"
                            }`;
                            const eventContent = (
                              <>
                                <span className="font-bold">{appointment.time}</span>
                                <span className="hidden sm:inline"> · </span>
                                <span className="hidden sm:inline">{appointment.customerName}</span>
                                <span className="sm:hidden"> {appointment.customerName.split(" ")[0]}</span>
                              </>
                            );
                            return appointment.status === "SCHEDULED" ? (
                              <button
                                key={appointment.id}
                                type="button"
                                title={`Reschedule ${appointment.customerName}`}
                                aria-label={`Reschedule appointment for ${appointment.customerName} at ${appointment.time}`}
                                onClick={() => openEditForm(appointment)}
                                className={`${eventClassName} hover:bg-sky-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500`}
                              >
                                {eventContent}
                              </button>
                            ) : (
                              <div
                                key={appointment.id}
                                title={`${appointment.time} · ${appointment.customerName} · ${appointment.vehicleInfo} · ${appointment.serviceType}`}
                                className={eventClassName}
                              >
                                {eventContent}
                              </div>
                            );
                          })()
                        ))}
                        {dayItems.length > (view === "MONTH" ? 2 : 5) && (
                          <p className="px-1 text-[9px] font-medium text-slate-500">+{dayItems.length - (view === "MONTH" ? 2 : 5)} more</p>
                        )}
                      </div>
                    </section>
                  );
                })}
              </div>
              {visibleCalendarAppointmentCount === 0 && (
                <div className="border-t border-slate-100 p-6 text-center text-sm text-slate-500">
                  {search ? "No matching appointments in this period." : activeTab === "COMPLETED" ? "No completed appointments in this period." : "No appointments in this period."}
                </div>
              )}
            </div>
          )}
        </div>
      </section>
    </div>,
    <KioskHeader
      title="Appointments"
      description="Book a visit and keep every appointment status in one place."
      onBack={onBack}
      icon={CalendarDays}
    />,
  );
}

const urgencyLabels = {
  overdue: "Check-up overdue",
  soon: "Check-up window open",
  upcoming: "Check-up coming soon",
  future: "Warranty active",
  done: "Check-up complete",
  "no-warranty": "No warranty period",
};

const urgencyStyles = {
  overdue: "border-red-200 bg-red-50 text-red-700",
  soon: "border-amber-200 bg-amber-50 text-amber-800",
  upcoming: "border-blue-200 bg-blue-50 text-blue-700",
  future: "border-slate-200 bg-slate-50 text-slate-600",
  done: "border-emerald-200 bg-emerald-50 text-emerald-700",
  "no-warranty": "border-slate-200 bg-slate-50 text-slate-600",
};

export function SelfKioskWarranty({ onBack }: { onBack: () => void }) {
  const { toast } = useToast();
  const [search, setSearch] = useState("");
  const [activeItem, setActiveItem] = useState<KioskWarrantyItem | null>(null);
  const [checkupDate, setCheckupDate] = useState(localDateValue());
  const [checkupNotes, setCheckupNotes] = useState("");
  const { data: warrantyItems = [], isLoading: itemsLoading, isError: itemsError } = useQuery<KioskWarrantyItem[]>({
    queryKey: ["/api/warranty-items"],
  });
  const { data: followUps = [], isLoading: followUpsLoading, isError: followUpsError } = useQuery<WarrantyFollowUp[]>({
    queryKey: ["/api/warranty-followups"],
  });

  const eligibleItems = warrantyItems.filter(
    (item) => !item.ppfInspectionOnly && Boolean(String(item.warrantyPeriod || "").trim()),
  );
  const filteredItems = useMemo(() => {
    const query = search.trim().toLowerCase();
    return eligibleItems
      .filter((item) => query.length < 3 || [
          item.customerName,
          item.customerPhone,
          item.vehicleInfo,
          item.licensePlate,
          item.itemName,
          item.invoiceNo,
        ].some((value) => String(value || "").toLowerCase().includes(query)))
      .sort((a, b) => {
        const rank = { overdue: 0, soon: 1, upcoming: 2, future: 3, done: 4, "no-warranty": 5 };
        const urgencyA = getWarrantyCheckupUrgency(a.invoiceDate, a.warrantyPeriod, getFollowUp(a));
        const urgencyB = getWarrantyCheckupUrgency(b.invoiceDate, b.warrantyPeriod, getFollowUp(b));
        return rank[urgencyA] - rank[urgencyB];
      });
  }, [eligibleItems, followUps, search]);

  function getFollowUp(item: KioskWarrantyItem) {
    return followUps.find((followUp) => followUp.invoiceId === item.invoiceId && followUp.serviceName === item.itemName);
  }

  const saveCheckup = useMutation({
    mutationFn: async ({ item, followUp, date, notes }: {
      item: KioskWarrantyItem;
      followUp?: WarrantyFollowUp;
      date: string;
      notes: string;
    }) => {
      const patch = { checkupStatus: "done", checkupDate: date, checkupNotes: notes };
      if (followUp?.id) {
        const response = await apiRequest("PATCH", `/api/warranty-followups/${followUp.id}`, patch);
        return response.json();
      }
      const response = await apiRequest("POST", "/api/warranty-followups", {
        invoiceId: item.invoiceId,
        jobCardId: item.jobCardId || "",
        jobNo: item.invoiceNo || "",
        customerName: item.customerName,
        customerPhone: item.customerPhone,
        vehicleInfo: item.vehicleInfo,
        licensePlate: item.licensePlate,
        serviceName: item.itemName,
        serviceType: item.itemType,
        warrantyPeriod: item.warrantyPeriod,
        serviceDate: item.serviceDate || item.invoiceDate,
        ...patch,
      });
      return response.json();
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["/api/warranty-followups"] });
      setActiveItem(null);
      setCheckupNotes("");
      toast({ title: "Check-up saved to the warranty record" });
    },
    onError: (error: Error) => toast({
      title: "Could not save the check-up",
      description: error.message || "Refresh and try again.",
      variant: "destructive",
    }),
  });

  const openCheckupForm = (item: KioskWarrantyItem) => {
    setActiveItem(item);
    const followUp = getFollowUp(item);
    setCheckupDate(followUp?.checkupDate || localDateValue());
    setCheckupNotes(followUp?.checkupNotes || "");
  };

  return kioskFrame(
    <div className="space-y-5">
      <Card className="border-blue-100 bg-blue-50/60">
        <CardContent className="flex gap-3 p-4">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-blue-700" />
          <div>
            <p className="font-semibold text-blue-950">Find a customer’s warranty record</p>
            <p className="mt-1 text-sm text-blue-900/80">Search by phone number, customer, vehicle, registration, service, or invoice. Only items with a recorded warranty period appear here.</p>
          </div>
        </CardContent>
      </Card>

      <div className="relative">
        <Search className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
        <Input
          aria-label="Search warranty records"
          placeholder="Enter at least 3 characters — phone is fastest"
          className="h-12 bg-white pl-12 text-base shadow-sm"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </div>

      {itemsLoading || followUpsLoading ? (
        <div className="flex items-center justify-center gap-2 rounded-xl border bg-white py-12 text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin" /> Loading warranty records…
        </div>
      ) : itemsError || followUpsError ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          Warranty details could not be loaded. Refresh and try again.
        </div>
      ) : eligibleItems.length === 0 ? (
        <div className="rounded-xl border border-dashed bg-white p-10 text-center">
          <AlertCircle className="mx-auto h-8 w-8 text-slate-400" />
          <p className="mt-3 font-medium text-slate-800">No warranty records available</p>
          <p className="mt-1 text-sm text-slate-500">Items with a recorded warranty period will appear here automatically.</p>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-xl border border-dashed bg-white p-10 text-center">
          <AlertCircle className="mx-auto h-8 w-8 text-slate-400" />
          <p className="mt-3 font-medium text-slate-800">No warranty records found</p>
          <p className="mt-1 text-sm text-slate-500">Check the spelling or try the customer’s phone or registration number.</p>
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-sm font-medium text-slate-600">
            {filteredItems.length} {search.trim().length >= 3 ? "matching " : ""}warranty {filteredItems.length === 1 ? "record" : "records"}
          </p>
          {search.trim().length > 0 && search.trim().length < 3 && (
            <p className="text-xs text-slate-500">Enter at least 3 characters to filter the records.</p>
          )}
          {filteredItems.map((item) => {
            const followUp = getFollowUp(item);
            const urgency = getWarrantyCheckupUrgency(item.invoiceDate, item.warrantyPeriod, followUp);
            const window = getWarrantyCheckupWindow(item.invoiceDate, item.warrantyPeriod);
            const key = `${item.invoiceId}:${item.itemId}`;
            const isEditing = activeItem ? `${activeItem.invoiceId}:${activeItem.itemId}` === key : false;
            return (
              <Card key={key} className="overflow-hidden">
                <CardContent className="space-y-4 p-4 sm:p-5">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-lg font-semibold text-slate-950">{item.customerName}</h2>
                        <Badge className={urgencyStyles[urgency]} variant="outline">{urgencyLabels[urgency]}</Badge>
                      </div>
                      <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-600">
                        <span className="inline-flex items-center gap-1.5"><Phone className="h-4 w-4" />{item.customerPhone || "Phone not recorded"}</span>
                        <span className="inline-flex items-center gap-1.5"><Car className="h-4 w-4" />{item.vehicleInfo || "Vehicle not recorded"}</span>
                        {item.licensePlate && <span className="font-medium">{item.licensePlate}</span>}
                      </p>
                    </div>
                    <Badge variant="secondary">{item.business || "Business not recorded"}</Badge>
                  </div>

                  <div className="rounded-lg bg-slate-50 p-3">
                    <p className="font-semibold text-slate-900">{item.itemName}</p>
                    <p className="text-sm text-slate-600">{item.itemType} · Invoice {item.invoiceNo || "—"}</p>
                  </div>

                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div><p className="text-xs font-medium uppercase text-slate-500">Warranty</p><p className="mt-1 font-semibold">{item.warrantyPeriod}</p></div>
                    <div><p className="text-xs font-medium uppercase text-slate-500">Warranty start</p><p className="mt-1 font-medium">{safeFormatDate(item.invoiceDate)}</p></div>
                    <div><p className="text-xs font-medium uppercase text-slate-500">Check-up window</p><p className="mt-1 font-medium">{window ? `${safeFormatDate(window.windowStart)} – ${safeFormatDate(window.windowEnd)}` : "Not available"}</p></div>
                    <div><p className="text-xs font-medium uppercase text-slate-500">Warranty expiry</p><p className="mt-1 font-medium">{window ? safeFormatDate(window.expiryDate) : "Not available"}</p></div>
                  </div>

                  <div className="grid gap-2 rounded-lg border border-slate-200 p-3 sm:grid-cols-2">
                    <div className="flex items-start gap-2">
                      <CheckCircle2 className={`mt-0.5 h-4 w-4 ${followUp?.checkupStatus === "done" ? "text-emerald-600" : "text-slate-400"}`} />
                      <div>
                        <p className="text-sm font-medium">Check-up: {followUp?.checkupStatus === "done" ? "Done" : "Pending"}</p>
                        <p className="text-xs text-slate-500">{followUp?.checkupDate ? `Recorded ${safeFormatDate(followUp.checkupDate)}` : "No completed check-up recorded"}</p>
                        {followUp?.checkupNotes && <p className="mt-1 text-xs text-slate-600">{followUp.checkupNotes}</p>}
                      </div>
                    </div>
                    <div className="flex items-start gap-2">
                      <Clock className={`mt-0.5 h-4 w-4 ${followUp?.topupStatus === "done" || followUp?.topupStatus === "not_applicable" ? "text-emerald-600" : "text-slate-400"}`} />
                      <div>
                        <p className="text-sm font-medium">Top-up: {followUp?.topupStatus === "done" ? "Done" : followUp?.topupStatus === "not_applicable" ? "Not required" : "Pending"}</p>
                        <p className="text-xs text-slate-500">{followUp?.topupDate ? `Recorded ${safeFormatDate(followUp.topupDate)}` : "No top-up record"}</p>
                        {followUp?.topupNotes && <p className="mt-1 text-xs text-slate-600">{followUp.topupNotes}</p>}
                      </div>
                    </div>
                  </div>

                  {isEditing ? (
                    <form
                      className="space-y-3 rounded-lg border border-red-100 bg-red-50/40 p-3"
                      onSubmit={(event) => {
                        event.preventDefault();
                        saveCheckup.mutate({
                          item,
                          followUp,
                          date: checkupDate,
                          notes: checkupNotes.trim(),
                        });
                      }}
                    >
                      <div className="grid gap-3 sm:grid-cols-2">
                        <label className="space-y-1.5 text-sm font-medium">
                          Check-up date
                          <Input type="date" value={checkupDate} onChange={(event) => setCheckupDate(event.target.value)} required />
                        </label>
                        <label className="space-y-1.5 text-sm font-medium">
                          Notes (optional)
                          <Textarea rows={2} value={checkupNotes} onChange={(event) => setCheckupNotes(event.target.value)} placeholder="Add observations or work done" />
                        </label>
                      </div>
                      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                        <Button type="button" variant="outline" onClick={() => setActiveItem(null)}>Close</Button>
                        <Button type="submit" disabled={saveCheckup.isPending}>
                          {saveCheckup.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                          Save check-up
                        </Button>
                      </div>
                    </form>
                  ) : (
                    <Button
                      type="button"
                      variant={followUp?.checkupStatus === "done" ? "outline" : "default"}
                      onClick={() => openCheckupForm(item)}
                    >
                      <CheckCircle2 className="mr-2 h-4 w-4" />
                      {followUp?.checkupStatus === "done" ? "Update check-up record" : "Record completed check-up"}
                    </Button>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>,
    <KioskHeader
      title="Warranty & check-ups"
      description="Look up warranty coverage and record customer check-ups."
      onBack={onBack}
      icon={ShieldCheck}
    />,
  );
}
