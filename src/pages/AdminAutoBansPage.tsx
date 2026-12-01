import React, { useEffect, useState } from "react";
import { ChevronRight, Unlock, Search, RefreshCw, Globe, Monitor, User, AlertTriangle } from "lucide-react";
import { showToast } from "../components/ToastContainer";

interface Props {
  adminFetch: (url: string, options?: RequestInit) => Promise<Response>;
  onBack: () => void;
}

interface Ban {
  id: string;
  server: "store" | "admin";
  type: "ip" | "device";
  key: string;
  reason_label: string;
  until: number;
  created_at: number | null;
  permanent: boolean;
  ips: string[];
  users: { id: number; name: string; email: string }[];
}

const remaining = (until: number, now: number) => {
  const ms = Math.max(0, until - now);
  const h = Math.floor(ms / 3600000);
  const m = Math.ceil((ms % 3600000) / 60000);
  return h > 0 ? `${h} ساعة ${m} دقيقة` : `${m} دقيقة`;
};

/** [AUTO-BANS] رفع الحظر التلقائي المؤقت (فخ العسل، تجاوز حد الطلبات، بصمة الجهاز...) — بحث بالاسم/الإيميل/الـ IP. */
export default function AdminAutoBansPage({ adminFetch, onBack }: Props) {
  const [q, setQ] = useState("");
  const [applied, setApplied] = useState("");
  const [bans, setBans] = useState<Ban[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [storeReachable, setStoreReachable] = useState(true);
  const [now, setNow] = useState(Date.now());

  const load = async (term = applied) => {
    setLoading(true);
    try {
      const res = await adminFetch(`/api/admin/auto-bans${term ? `?q=${encodeURIComponent(term)}` : ""}`);
      const d = await res.json().catch(() => ({}));
      if (res.ok) { setBans(d.bans || []); setStoreReachable(d.storeReachable !== false); setNow(d.now || Date.now()); }
      else { setBans([]); showToast(d?.error || "تعذّر تحميل قائمة الحظر", "error"); }
    } catch { setBans([]); }
    setLoading(false);
  };
  useEffect(() => { load(""); }, []);

  const search = (e?: React.FormEvent) => { e?.preventDefault(); const t = q.trim(); setApplied(t); load(t); };
  const clear = () => { setQ(""); setApplied(""); load(""); };

  const lift = async (body: { all?: boolean; ids?: string[] }, confirmText?: string) => {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(true);
    try {
      const res = await adminFetch("/api/admin/auto-bans/lift", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const d = await res.json().catch(() => ({}));
      if (res.ok) {
        showToast(d.lifted ? `تم رفع الحظر (${d.lifted})` : "لا يوجد حظر فعّال لرفعه", "success");
        if (d.storeOk === false) showToast("تعذّر الوصول لخادم المتجر — رُفع الحظر من اللوحة فقط", "error");
        await load();
      } else showToast(d?.error || "فشل رفع الحظر", "error");
    } catch { showToast("فشل رفع الحظر", "error"); }
    setBusy(false);
  };

  return (
    <div className="space-y-4 pb-20" dir="rtl">
      <div className="flex items-center gap-2">
        <button onClick={onBack} className="text-gray-500 p-1 -m-1"><ChevronRight size={22} /></button>
        <h2 className="font-black text-lg text-gray-800 flex items-center gap-2"><Unlock size={18} className="text-emerald-600" /> رفع الحظر التلقائي</h2>
        <button onClick={() => load()} disabled={loading} className="mr-auto p-2 rounded-lg bg-gray-100 text-gray-600 disabled:opacity-40" aria-label="تحديث"><RefreshCw size={16} className={loading ? "animate-spin" : ""} /></button>
      </div>

      <p className="text-[11px] leading-relaxed text-gray-500 bg-gray-50 rounded-lg p-3">
        الحظر المؤقت الذي يضعه نظام الحماية تلقائياً: الوقوع في فخ العسل (24 ساعة)، تجاوز حد الطلبات، أدوات الفحص، وحظر بصمة الجهاز الذي لا يُرفع بتغيير الـ IP. ابحث باسم المستخدم أو بريده أو رقم حسابه أو الـ IP وارفع الحظر فوراً.
      </p>

      <form onSubmit={search} className="flex gap-2">
        <div className="relative flex-1">
          <Search size={15} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input value={q} onChange={e => setQ(e.target.value)} maxLength={120} placeholder="اسم المستخدم، الإيميل، رقم الحساب أو الـ IP"
            className="w-full bg-white border border-gray-200 rounded-lg pr-9 pl-3 py-2.5 text-sm outline-none" />
        </div>
        <button type="submit" className="px-4 rounded-lg bg-[var(--brand)] text-white text-xs font-bold">بحث</button>
      </form>

      {!storeReachable && (
        <p className="text-[11px] font-bold text-amber-700 bg-amber-50 rounded-lg p-2.5 flex items-center gap-1.5"><AlertTriangle size={14} /> تعذّر الاتصال بخادم المتجر — المعروض من خادم اللوحة فقط.</p>
      )}

      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-black text-gray-700">
          {applied ? <>نتائج «{applied}»: {bans.length}</> : <>المحظورون حالياً: {bans.length}</>}
          {applied && <button onClick={clear} className="mr-2 text-[11px] font-bold text-[var(--brand)]">عرض الكل</button>}
        </p>
        {bans.length > 0 && (
          applied ? (
            <button disabled={busy} onClick={() => lift({ ids: bans.map(b => b.id) }, `رفع الحظر عن كل نتائج البحث (${bans.length})؟`)}
              className="px-3 py-2 rounded-lg bg-emerald-600 text-white text-[11px] font-bold disabled:opacity-40">رفع حظر النتائج</button>
          ) : (
            <button disabled={busy} onClick={() => lift({ all: true }, "رفع كل الحظر التلقائي عن الجميع (المتجر واللوحة)؟")}
              className="px-3 py-2 rounded-lg bg-red-600 text-white text-[11px] font-bold disabled:opacity-40">رفع الحظر عن الجميع</button>
          )
        )}
      </div>

      {loading ? <p className="text-center text-sm text-gray-400 py-10">جاري التحميل...</p>
        : bans.length === 0 ? (
          <p className="text-center text-sm text-gray-500 bg-gray-50 rounded-xl p-6">{applied ? "لا يوجد حظر تلقائي مطابق لهذا البحث." : "لا يوجد أي حظر تلقائي حالياً."}</p>
        ) : (
          <div className="space-y-2">
            {bans.map(b => (
              <div key={b.id} className="bg-white border border-gray-100 rounded-xl p-3 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1">
                    <p className="text-sm font-bold text-gray-800 flex items-center gap-1.5 min-w-0">
                      {b.type === "ip" ? <Globe size={14} className="shrink-0 text-sky-600" /> : <Monitor size={14} className="shrink-0 text-purple-600" />}
                      <span className="truncate font-mono" dir="ltr">{b.type === "ip" ? b.key : `${b.key.slice(0, 16)}…`}</span>
                    </p>
                    <p className="text-[11px] text-gray-600">{b.reason_label}</p>
                  </div>
                  <button disabled={busy} onClick={() => lift({ ids: [b.id] })}
                    className="shrink-0 px-3 py-2 rounded-lg bg-emerald-50 text-emerald-700 text-[11px] font-bold disabled:opacity-40 flex items-center gap-1"><Unlock size={13} /> رفع الحظر</button>
                </div>
                <div className="flex flex-wrap gap-1.5 text-[10px] font-bold">
                  <span className="bg-amber-50 text-amber-700 rounded-md px-2 py-0.5">متبقي: {b.permanent ? "دائم" : remaining(b.until, now)}</span>
                  <span className="bg-gray-100 text-gray-600 rounded-md px-2 py-0.5">{b.type === "ip" ? "حظر IP" : "حظر جهاز"}</span>
                  <span className="bg-gray-100 text-gray-600 rounded-md px-2 py-0.5">{b.server === "store" ? "المتجر" : "لوحة التحكم"}</span>
                  {b.type === "device" && b.ips.length > 0 && <span className="bg-gray-100 text-gray-600 rounded-md px-2 py-0.5 font-mono" dir="ltr">{b.ips.slice(-3).join(" , ")}</span>}
                  {b.created_at && <span className="bg-gray-100 text-gray-500 rounded-md px-2 py-0.5">بدأ: {new Date(b.created_at).toLocaleString("ar-EG", { hour: "2-digit", minute: "2-digit", day: "numeric", month: "numeric" })}</span>}
                </div>
                {b.users.length > 0 ? (
                  <div className="space-y-1">
                    {b.users.map(u => (
                      <p key={u.id} className="text-[11px] text-gray-700 flex items-center gap-1.5 min-w-0">
                        <User size={12} className="shrink-0 text-gray-400" />
                        <span className="font-bold truncate">{u.name || "—"}</span>
                        <span className="text-gray-400 truncate" dir="ltr">{u.email}</span>
                        <span className="shrink-0 text-gray-400">#{u.id}</span>
                      </p>
                    ))}
                  </div>
                ) : <p className="text-[11px] text-gray-400">غير مرتبط بحساب معروف (زائر أو بوت)</p>}
              </div>
            ))}
          </div>
        )}
    </div>
  );
}
