"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@clerk/nextjs";
import { AlertTriangle, Flag, Loader2, RefreshCw, Undo2, X } from "lucide-react";
import { Pager } from "@/components/pager";

type FlaggedAccount = {
  userId: string;
  email: string;
  plan: string;
  flagSource: string;
  reason: string | null;
  freeTokensUsed: number;
  penaltyStatus: string;
};

type PageData = {
  accounts?: FlaggedAccount[];
  page?: number;
  perPage?: number;
  total?: number;
  totalPages?: number;
};

const PAGE_SIZE = 20;

/** Enforcement-state management only; signup analysis/evidence is owned by devora-analyst. */
export function AdminFlaggedAccountsSection() {
  const { getToken } = useAuth();
  const [accounts, setAccounts] = useState<FlaggedAccount[]>([]);
  const [page, setPage] = useState(1);
  const [pager, setPager] = useState({ total: 0, perPage: PAGE_SIZE, totalPages: 1 });
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const load = useCallback(async (pageNo: number) => {
    setStatus("loading");
    try {
      const token = await getToken();
      const res = await fetch(`/backend/api/v1/admin/users/risk/flagged?page=${pageNo}&limit=${PAGE_SIZE}`, {
        headers: { Authorization: `Bearer ${token ?? ""}` },
        cache: "no-store",
      });
      if (!res.ok) throw new Error(`Request failed (${res.status})`);
      const data = await res.json() as PageData;
      const rows = Array.isArray(data.accounts) ? data.accounts : [];
      const total = Number(data.total ?? 0);
      const perPage = Number(data.perPage ?? PAGE_SIZE);
      const totalPages = Number(data.totalPages ?? 1);
      if (rows.length === 0 && total > 0 && pageNo > totalPages) {
        setPage(totalPages);
        void load(totalPages);
        return;
      }
      setAccounts(rows.map(row => ({
        userId: String(row.userId ?? ""),
        email: String(row.email ?? ""),
        plan: String(row.plan ?? "—"),
        flagSource: String(row.flagSource ?? "manual"),
        reason: typeof row.reason === "string" ? row.reason : null,
        freeTokensUsed: Number(row.freeTokensUsed ?? 0),
        penaltyStatus: String(row.penaltyStatus ?? "pending"),
      })));
      setPager({ total, perPage, totalPages });
      setPage(Number(data.page ?? pageNo));
      setStatus("ready");
    } catch {
      setStatus("error");
    }
  }, [getToken]);

  useEffect(() => { void load(page); }, [load, page, refreshKey]);

  const clearFlag = async (account: FlaggedAccount) => {
    setBusyId(account.userId);
    setNotice(null);
    try {
      const token = await getToken();
      const res = await fetch("/backend/api/v1/admin/users/risk/flagged/clear", {
        method: "POST",
        headers: { Authorization: `Bearer ${token ?? ""}`, "Content-Type": "application/json" },
        body: JSON.stringify({ userId: account.userId }),
      });
      const body = await res.json().catch(() => null) as { error?: { message?: string } } | null;
      if (!res.ok) throw new Error(body?.error?.message ?? "Could not clear the flag.");
      setNotice({ kind: "ok", text: `${account.email} unflagged.` });
      await load(page);
    } catch (error) {
      setNotice({ kind: "error", text: error instanceof Error ? error.message : "Could not reach the backend." });
    } finally {
      setBusyId(null);
    }
  };

  return <section className="console-section">
    <div className="section-title-row">
      <div>
        <span className="section-index">03</span>
        <div>
          <h2>Flagged accounts</h2>
          <p>Signup enforcement status only. Risk analysis and evidence are handled separately by Devora Analyst.</p>
        </div>
      </div>
      <button className="button button-outline compact-button" type="button" onClick={() => setRefreshKey(k => k + 1)} disabled={status === "loading"}>
        <RefreshCw size={14}/> Refresh
      </button>
    </div>

    {notice && <p className={notice.kind === "ok" ? "voucher-message voucher-ok" : "voucher-message voucher-error"} role="status">
      {notice.kind === "ok" ? <Flag size={14}/> : <X size={14}/>} {notice.text}
    </p>}

    <div className="model-table-wrap">
      {status === "loading" && <div className="table-empty"><Loader2 size={19} className="row-spinner"/><strong>Loading flagged accounts…</strong></div>}
      {status === "error" && <div className="table-empty"><AlertTriangle size={19}/><strong>Could not load flagged accounts</strong><button className="button button-outline compact-button" type="button" onClick={() => void load(page)}>Retry</button></div>}
      {status === "ready" && (accounts.length === 0
        ? <div className="table-empty"><Flag size={19}/><strong>No flagged accounts</strong><p>Accounts flagged by signup enforcement will appear here.</p></div>
        : <table className="model-table">
            <thead><tr><th>ACCOUNT</th><th>PLAN</th><th>SOURCE</th><th>REASON</th><th>FREE TOKENS</th><th>STATUS</th><th>ACTION</th></tr></thead>
            <tbody>{accounts.map(account => <tr key={account.userId}>
              <td><strong>{account.email}</strong></td>
              <td><span className="plan-tag">{account.plan}</span></td>
              <td className="cell-muted">{account.flagSource}</td>
              <td className="cell-muted">{account.reason ?? "—"}</td>
              <td className="cell-num">{account.freeTokensUsed.toLocaleString("en-US")}</td>
              <td><span className={`outcome-pill ${account.penaltyStatus === "penalized" ? "outcome-error" : "outcome-ok"}`}>{account.penaltyStatus}</span></td>
              <td><button className="row-action" type="button" title="Unflag account" aria-label={`Unflag ${account.email}`} onClick={() => void clearFlag(account)} disabled={busyId === account.userId}>
                {busyId === account.userId ? <Loader2 size={14} className="row-spinner"/> : <Undo2 size={14}/>}
              </button></td>
            </tr>)}</tbody>
          </table>)}
    </div>

    {status === "ready" && pager.total > 0 && <Pager page={page} perPage={pager.perPage} total={pager.total} totalPages={pager.totalPages} onPage={setPage} busy={false}/>}
  </section>;
}
