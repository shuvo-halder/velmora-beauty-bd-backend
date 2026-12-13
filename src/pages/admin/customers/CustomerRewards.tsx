import React, { useEffect, useState } from "react";
import { Gift, Search, RefreshCw, XCircle } from "lucide-react";
import { customerRewardService } from "../../../services/customer-reward.service";
import { notify } from "../../../lib/notify";

export function CustomerRewards() {
  const [rewards, setRewards] = useState<any[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<any>(null);
  const [manualCustomerId, setManualCustomerId] = useState("");
  const [form, setForm] = useState({ discountType: "percentage", discountValue: 10, validDays: 30 });

  const load = async () => { setLoading(true); try { const data = await customerRewardService.list({ search }); setRewards(data.rewards || []); } catch (e: any) { notify.apiError(e, "Failed to load customer rewards."); } finally { setLoading(false); } };
  useEffect(() => { load(); }, []);

  const assign = async (e: React.FormEvent) => {
    e.preventDefault();
    try { await customerRewardService.assign(selected.id, form); notify.success("Reward assigned", "Coupon reward assigned to customer."); setSelected(null); load(); } catch (e: any) { notify.apiError(e, "Failed to assign reward."); }
  };

  const revoke = async (id: string) => { try { await customerRewardService.revoke(id); notify.success("Reward revoked", "The reward coupon is now inactive."); load(); } catch (e: any) { notify.apiError(e, "Failed to revoke reward."); } };

  return <div className="p-6 space-y-6 max-w-7xl mx-auto">
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3"><div><h1 className="text-2xl font-bold">Customer Rewards</h1><p className="text-sm text-muted-foreground">Automatic reward after 3 delivered/completed purchases and manual assignments.</p></div><button onClick={load} className="inline-flex items-center gap-2 px-3 py-2 border rounded-md text-sm"><RefreshCw size={15} />Refresh</button></div>
    <form onSubmit={(e) => { e.preventDefault(); load(); }} className="flex gap-2 max-w-md"><div className="relative flex-1"><Search className="absolute left-3 top-2.5 text-muted-foreground" size={16}/><input className="w-full border rounded-md pl-9 pr-3 py-2 text-sm" placeholder="Search name, email or phone" value={search} onChange={e => setSearch(e.target.value)} /></div><button className="px-4 py-2 rounded-md bg-primary text-white text-sm">Search</button></form>
    <div className="overflow-x-auto bg-card border rounded-xl"><table className="w-full text-sm"><thead><tr className="border-b text-left"><th className="p-3">Customer</th><th className="p-3">Phone</th><th className="p-3">Coupon</th><th className="p-3">Reward</th><th className="p-3">Valid until</th><th className="p-3">Action</th></tr></thead><tbody>{loading ? <tr><td colSpan={6} className="p-8 text-center">Loading...</td></tr> : rewards.map(r => <tr key={r.id} className="border-b last:border-0"><td className="p-3 font-medium">{r.customer ? `${r.customer.firstName || ""} ${r.customer.lastName || ""}`.trim() || r.customer.email : "—"}</td><td className="p-3">{r.customer?.phone || "—"}</td><td className="p-3 font-mono">{r.code}</td><td className="p-3">{r.discountType === "free_shipping" ? "Free shipping" : `${r.discountValue}${r.discountType === "percentage" ? "%" : " BDT"}`}<div className="text-xs text-muted-foreground">{r.rewardSource || "MANUAL"}{r.rewardOrderCount ? ` • ${r.rewardOrderCount} purchases` : ""}</div></td><td className="p-3">{new Date(r.validUntil).toLocaleDateString()}</td><td className="p-3"><button onClick={() => revoke(r.id)} className="text-red-600 inline-flex items-center gap-1 text-xs"><XCircle size={14}/>Revoke</button></td></tr>)}{!loading && !rewards.length && <tr><td colSpan={6} className="p-8 text-center text-muted-foreground">No rewards found.</td></tr>}</tbody></table></div>
    <div className="border rounded-xl p-4"><h2 className="font-semibold mb-3 flex items-center gap-2"><Gift size={18}/>Manual reward assignment</h2><div className="flex flex-col sm:flex-row gap-2"><input className="flex-1 border rounded p-2 text-sm" placeholder="Customer ID" value={manualCustomerId} onChange={e => setManualCustomerId(e.target.value)} /><button type="button" disabled={!manualCustomerId} onClick={() => setSelected({ id: manualCustomerId })} className="px-4 py-2 bg-primary text-white rounded text-sm disabled:opacity-50">Assign reward</button></div><p className="text-xs text-muted-foreground mt-2">Customer ID is available in the customer details page URL.</p></div>
    {selected && <div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50"><form onSubmit={assign} className="bg-white rounded-xl p-6 w-full max-w-md space-y-4"><div className="flex justify-between"><h2 className="font-bold">Assign reward</h2><button type="button" onClick={() => setSelected(null)}><XCircle size={18}/></button></div><select className="w-full border rounded p-2" value={form.discountType} onChange={e => setForm({...form, discountType:e.target.value})}><option value="percentage">Percentage discount</option><option value="fixed">Fixed discount</option><option value="free_shipping">Free shipping</option></select><input className="w-full border rounded p-2" type="number" min="0" value={form.discountValue} disabled={form.discountType === "free_shipping"} onChange={e => setForm({...form, discountValue:Number(e.target.value)})}/><input className="w-full border rounded p-2" type="number" min="1" value={form.validDays} onChange={e => setForm({...form, validDays:Number(e.target.value)})}/><button className="w-full bg-primary text-white rounded p-2">Assign coupon</button></form></div>}
  </div>;
}
