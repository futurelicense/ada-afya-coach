import { useCallback, useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, Layers, Users as UsersIcon, Crown, Inbox, Wallet, Store, Dumbbell, Building2, Sparkles } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useToast } from "@/hooks/use-toast";
import { naira } from "@/lib/marketplaceService";
import { paystackService, OwedRefund } from "@/lib/paystackService";
import { EmptyState } from "@/components/EmptyState";
import { RolePageHeader, RoleStatGrid } from "@/components/RoleWorkspace";
import type { UserRole } from "@/lib/userDataService";

const ROLES: UserRole[] = ["user", "vendor", "trainer", "gym_owner", "influencer", "admin"];

/* ── Overview ─────────────────────────────────────────── */
function Overview() {
  const [data, setData] = useState<Record<string, number> | null>(null);
  useEffect(() => {
    void supabase.rpc("admin_overview").then(({ data }) => setData((data as Record<string, number>) ?? {}));
  }, []);
  if (!data) return <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin" /></div>;
  return (
    <RoleStatGrid items={[
      { label: "Members", value: String(data.members ?? 0), icon: UsersIcon },
      { label: "Pro / Elite", value: `${data.pro ?? 0} / ${data.elite ?? 0}`, icon: Crown },
      { label: "Open requests", value: String(data.open_inquiries ?? 0), icon: Inbox },
      { label: "GMV", value: naira(data.gmv_naira ?? 0), icon: Wallet },
      { label: "Vendors", value: String(data.vendors ?? 0), icon: Store },
      { label: "Trainers", value: String(data.trainers ?? 0), icon: Dumbbell },
      { label: "Gyms", value: String(data.gyms ?? 0), icon: Building2 },
      { label: "Influencers", value: String(data.influencers ?? 0), icon: Sparkles },
    ]} />
  );
}

/* ── Inquiries ────────────────────────────────────────── */
interface Inq { id: string; type: string; listing_name: string; status: string; created_at: string; }
function Inquiries() {
  const { toast } = useToast();
  const [rows, setRows] = useState<Inq[]>([]);
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase.from("inquiries").select("id, type, listing_name, status, created_at").order("created_at", { ascending: false }).limit(200);
    setRows((data as Inq[]) ?? []); setLoading(false);
  }, []);
  useEffect(() => { void load(); }, [load]);
  const setStatus = async (id: string, status: string) => {
    const { error } = await supabase.from("inquiries").update({ status }).eq("id", id);
    if (error) toast({ variant: "destructive", title: error.message }); else void load();
  };
  if (loading) return <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin" /></div>;
  if (rows.length === 0) return <EmptyState icon={Inbox} title="No inquiries" description="Requests members send to businesses will show up here." />;
  return (
    <ul className="space-y-2">
      {rows.map((r) => (
        <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 border rounded-lg p-3">
          <div>
            <p className="font-medium text-sm capitalize">{r.type.replace(/_/g, " ")} — {r.listing_name}</p>
            <p className="text-xs text-muted-foreground">{new Date(r.created_at).toLocaleString()}</p>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant={r.status === "closed" ? "outline" : "secondary"}>{r.status}</Badge>
            {r.status !== "closed" && (
              <Button size="sm" variant="outline" onClick={() => void setStatus(r.id, "closed")}>Close</Button>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

/* ── Listings moderation ──────────────────────────────── */
const LISTING_TABLES: { table: string; label: string }[] = [
  { table: "vendors", label: "Vendors" },
  { table: "public_trainers", label: "Trainers" },
  { table: "gyms", label: "Gyms" },
  { table: "influencers", label: "Influencers" },
];
function Listings() {
  const { toast } = useToast();
  const [tab, setTab] = useState("vendors");
  const [rows, setRows] = useState<{ id: string; name: string; published: boolean | null }[]>([]);
  const [loading, setLoading] = useState(true);
  const load = useCallback(async (table: string) => {
    setLoading(true);
    const { data } = await supabase.from(table).select("id, name, published").order("created_at", { ascending: false });
    setRows((data as { id: string; name: string; published: boolean | null }[]) ?? []); setLoading(false);
  }, []);
  useEffect(() => { void load(tab); }, [tab, load]);
  const toggle = async (id: string, published: boolean) => {
    const { error } = await supabase.from(tab).update({ published }).eq("id", id);
    if (error) toast({ variant: "destructive", title: error.message });
    else setRows((prev) => prev.map((r) => (r.id === id ? { ...r, published } : r)));
  };
  return (
    <Tabs value={tab} onValueChange={setTab}>
      <TabsList>
        {LISTING_TABLES.map((t) => <TabsTrigger key={t.table} value={t.table}>{t.label}</TabsTrigger>)}
      </TabsList>
      {LISTING_TABLES.map((t) => (
        <TabsContent key={t.table} value={t.table}>
          {loading ? (
            <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin" /></div>
          ) : rows.length === 0 ? (
            <EmptyState icon={Layers} title="Nothing here yet" description="Listings in this category will appear once someone publishes one." />
          ) : (
            <ul className="space-y-2">
              {rows.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-2 border rounded-lg p-3">
                  <p className="font-medium text-sm">{r.name}</p>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground">{r.published === false ? "hidden" : "published"}</span>
                    <Switch checked={r.published !== false} onCheckedChange={(v) => void toggle(r.id, v)} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </TabsContent>
      ))}
    </Tabs>
  );
}

/* ── Users ────────────────────────────────────────────── */
interface Prof { id: string; name: string | null; email: string | null; role: UserRole; plan: string; }
function Users() {
  const { toast } = useToast();
  const [rows, setRows] = useState<Prof[]>([]);
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase.from("profiles").select("id, name, email, role, plan").order("created_at", { ascending: false }).limit(500);
    setRows((data as Prof[]) ?? []); setLoading(false);
  }, []);
  useEffect(() => { void load(); }, [load]);
  const setRole = async (id: string, role: UserRole) => {
    const { error } = await supabase.from("profiles").update({ role }).eq("id", id);
    if (error) toast({ variant: "destructive", title: error.message });
    else { setRows((prev) => prev.map((r) => (r.id === id ? { ...r, role } : r))); toast({ title: "Role updated" }); }
  };
  const filtered = rows.filter((r) =>
    !q || (r.name ?? "").toLowerCase().includes(q.toLowerCase()) || (r.email ?? "").toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="space-y-3">
      <Input placeholder="Search name or email" value={q} onChange={(e) => setQ(e.target.value)} className="max-w-sm" />
      {loading ? (
        <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin" /></div>
      ) : (
        <ul className="space-y-2">
          {filtered.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 border rounded-lg p-3">
              <div className="min-w-0">
                <p className="font-medium text-sm">{r.name ?? "—"}</p>
                <p className="text-xs text-muted-foreground truncate">{r.email} · {r.plan}</p>
              </div>
              <Select value={r.role} onValueChange={(v) => void setRole(r.id, v as UserRole)}>
                <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {ROLES.map((role) => <SelectItem key={role} value={role}>{role}</SelectItem>)}
                </SelectContent>
              </Select>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ── Challenges ───────────────────────────────────────── */
interface Ch { id: string; title: string; type: string; target_value: number; is_active: boolean; ends_at: string; }
function Challenges() {
  const { toast } = useToast();
  const [rows, setRows] = useState<Ch[]>([]);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState("");
  const [type, setType] = useState("workouts");
  const [target, setTarget] = useState("30");
  const [days, setDays] = useState("30");
  const load = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase.from("community_challenges").select("id, title, type, target_value, is_active, ends_at").order("created_at", { ascending: false });
    setRows((data as Ch[]) ?? []); setLoading(false);
  }, []);
  useEffect(() => { void load(); }, [load]);
  const create = async () => {
    if (!title.trim()) return;
    const ends = new Date(Date.now() + Number(days) * 86400000).toISOString();
    const { error } = await supabase.from("community_challenges").insert({
      title: title.trim(), type, target_value: Number(target) || 1, target_unit: type === "calories" ? "kcal" : "days",
      description: title.trim(), ends_at: ends, is_active: true,
    });
    if (error) { toast({ variant: "destructive", title: error.message }); return; }
    setTitle(""); void load();
  };
  const toggle = async (id: string, is_active: boolean) => {
    const { error } = await supabase.from("community_challenges").update({ is_active }).eq("id", id);
    if (error) toast({ variant: "destructive", title: error.message });
    else setRows((prev) => prev.map((r) => (r.id === id ? { ...r, is_active } : r)));
  };
  return (
    <div className="space-y-4">
      <div className="grid gap-2 sm:grid-cols-[1fr_130px_90px_90px_auto] items-end border rounded-lg p-3">
        <Input placeholder="Challenge title" value={title} onChange={(e) => setTitle(e.target.value)} />
        <Select value={type} onValueChange={setType}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            {["workouts", "calories", "streak", "water", "steps"].map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
          </SelectContent>
        </Select>
        <Input inputMode="numeric" placeholder="target" value={target} onChange={(e) => setTarget(e.target.value)} />
        <Input inputMode="numeric" placeholder="days" value={days} onChange={(e) => setDays(e.target.value)} />
        <Button onClick={() => void create()} disabled={!title.trim()}>Create</Button>
      </div>
      {loading ? (
        <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin" /></div>
      ) : (
        <ul className="space-y-2">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 border rounded-lg p-3">
              <div>
                <p className="font-medium text-sm">{r.title}</p>
                <p className="text-xs text-muted-foreground">{r.type} · target {r.target_value} · ends {new Date(r.ends_at).toLocaleDateString()}</p>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">{r.is_active ? "active" : "off"}</span>
                <Switch checked={r.is_active} onCheckedChange={(v) => void toggle(r.id, v)} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ── Refunds owed ─────────────────────────────────────── */
const REFUND_KIND_LABEL: Record<string, string> = {
  meal_order: "Meal order", trainer_booking: "Trainer session", partnership: "Partnership",
};
function Refunds() {
  const { toast } = useToast();
  const [rows, setRows] = useState<OwedRefund[]>([]);
  const [loading, setLoading] = useState(true);
  const [retrying, setRetrying] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await paystackService.processRefunds(true);
      setRows(result.owed);
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not load refunds");
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const retry = async () => {
    setRetrying(true);
    try {
      const result = await paystackService.processRefunds(false);
      setRows(result.owed);
      if (result.failed.length) {
        toast({
          variant: "destructive",
          title: `${result.failed.length} refund${result.failed.length === 1 ? "" : "s"} still failing`,
          description: result.failed[0].error,
        });
      } else {
        toast({ title: `${result.refunded} refund${result.refunded === 1 ? "" : "s"} sent` });
      }
    } catch (err) {
      toast({ variant: "destructive", title: err instanceof Error ? err.message : "Could not send refunds" });
    } finally {
      setRetrying(false);
    }
  };

  if (loading) return <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin" /></div>;
  if (loadError) return <EmptyState icon={Wallet} title="Could not load refunds" description={loadError} />;
  if (rows.length === 0) return <EmptyState icon={Wallet} title="No refunds owed" description="Payments that could not be fulfilled and are still waiting on a refund will show up here." />;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          {rows.length} refund{rows.length === 1 ? "" : "s"} owed · {naira(rows.reduce((s, r) => s + r.amount_naira, 0))}
        </p>
        <Button size="sm" onClick={() => void retry()} disabled={retrying} className="gap-2">
          {retrying && <Loader2 className="h-4 w-4 animate-spin" />}
          Send refunds now
        </Button>
      </div>
      <ul className="space-y-2">
        {rows.map((r) => (
          <li key={`${r.kind}-${r.id}`} className="flex flex-wrap items-center justify-between gap-2 border rounded-lg p-3">
            <div className="min-w-0">
              <p className="font-medium text-sm">{REFUND_KIND_LABEL[r.kind] ?? r.kind} · {naira(r.amount_naira)}</p>
              <p className="text-xs text-muted-foreground break-all">
                Ref {r.reference} · owed since {new Date(r.requested_at).toLocaleString()}
              </p>
            </div>
            <Badge variant="outline">refund pending</Badge>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ── Page ─────────────────────────────────────────────── */
const AdminDashboard = () => (
  <div className="space-y-6 animate-fade-in">
    <RolePageHeader title="Admin" subtitle="Platform overview, moderation, and user management." />
    <Tabs defaultValue="overview">
      <TabsList>
        <TabsTrigger value="overview">Overview</TabsTrigger>
        <TabsTrigger value="inquiries">Inquiries</TabsTrigger>
        <TabsTrigger value="listings">Listings</TabsTrigger>
        <TabsTrigger value="users">Users</TabsTrigger>
        <TabsTrigger value="challenges">Challenges</TabsTrigger>
        <TabsTrigger value="refunds">Refunds</TabsTrigger>
      </TabsList>
      <TabsContent value="overview"><Overview /></TabsContent>
      <TabsContent value="inquiries"><Inquiries /></TabsContent>
      <TabsContent value="listings"><Listings /></TabsContent>
      <TabsContent value="users"><Users /></TabsContent>
      <TabsContent value="challenges"><Challenges /></TabsContent>
      <TabsContent value="refunds"><Refunds /></TabsContent>
    </Tabs>
  </div>
);

export default AdminDashboard;
