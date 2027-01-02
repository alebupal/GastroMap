"use client";

import { useState, useEffect, useCallback } from "react";
import { copyText } from "@/lib/clipboard";
import {
  createInvitationAction,
  getAllInvitationsAction,
  deleteInvitationAction,
  type SafeInvitation,
} from "@/lib/actions/auth";
import { useT } from "@/lib/i18n/client";
import { InviteQrModal } from "@/components/ui/InviteQrModal";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";

export function InviteManager() {
  const { t } = useT();
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [createdUrl, setCreatedUrl] = useState<string | null>(null);
  const [copiedToken, setCopiedToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [invitations, setInvitations] = useState<SafeInvitation[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [qrInviteUrl, setQrInviteUrl] = useState<string | null>(null);
  const [inviteToDelete, setInviteToDelete] = useState<SafeInvitation | null>(null);

  const loadInvitations = useCallback(async () => {
    setLoadingList(true);
    try {
      const data = await getAllInvitationsAction();
      setInvitations(data);
    } catch {
      // Ignorar si no hay permisos
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    loadInvitations();
  }, [loadInvitations]);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccess(null);
    setCreatedUrl(null);

    const form = e.currentTarget;
    const formData = new FormData(form);
    const result = await createInvitationAction(formData);

    setLoading(false);
    if (result.error) {
      setError(result.error);
    } else if (result.url) {
      const fullUrl = `${window.location.origin}${result.url}`;
      setCreatedUrl(fullUrl);
      setSuccess(t("invites.generate_success"));
      form.reset();
      loadInvitations();
    }
  }

  function handleCopy(url: string, tokenId: string) {
    copyText(url).then((ok) => {
      if (!ok) window.prompt(t("invites.copy_prompt"), url);
      setCopiedToken(tokenId);
      setTimeout(() => setCopiedToken(null), 2500);
    });
  }

  async function confirmDeleteInvite() {
    if (!inviteToDelete) return;
    const invitation = inviteToDelete;
    setInviteToDelete(null);

    setDeletingId(invitation.id);
    setError(null);
    setSuccess(null);

    const res = await deleteInvitationAction(invitation.id);
    setDeletingId(null);

    if (res.error) {
      setError(res.error);
    } else {
      setSuccess(t("invites.delete_success"));
      loadInvitations();
    }
  }

  const now = new Date();

  return (
    <div className="w-full mt-4 p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 shadow-sm text-left space-y-4">
      {/* Cabecera */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-orange-50 dark:bg-orange-950/50 text-orange-600 dark:text-orange-400 flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-lg leading-none">confirmation_number</span>
          </span>
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <span>{t("invites.title")}</span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                {invitations.length}
              </span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t("invites.subtitle")}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setIsFormOpen(!isFormOpen)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold transition cursor-pointer self-start sm:self-center shadow-xs"
        >
          <span className="material-symbols-outlined text-sm leading-none">
            {isFormOpen ? "close" : "add"}
          </span>
          {!isFormOpen && <span>{t("invites.generate_btn")}</span>}
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 text-xs font-medium flex items-center gap-1.5">
          <span className="material-symbols-outlined text-sm leading-none shrink-0">warning</span>
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-medium">
          ✓ {success}
        </div>
      )}

      {/* Formulario desplegable para generar invitación */}
      {isFormOpen && (
        <form
          onSubmit={handleSubmit}
          className="p-4 rounded-xl border border-amber-500/30 bg-amber-500/5 space-y-3.5 animate-in fade-in duration-150"
        >
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wider">
              {t("invites.new_invite_title")}
            </h4>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
              {t("invites.email_label")}
            </label>
            <input
              type="email"
              name="email"
              placeholder={t("invites.email_placeholder")}
              className="w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 placeholder:text-slate-400 dark:placeholder:text-slate-600 focus:outline-none focus:ring-1 focus:ring-orange-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                {t("invites.role_granted")}
              </label>
              <select
                name="role"
                defaultValue="user"
                className="w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-orange-500"
              >
                <option value="user">{t("invites.role_standard_user")}</option>
                <option value="admin">{t("invites.role_admin")}</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                {t("invites.validity_time")}
              </label>
              <input
                type="number"
                name="days"
                defaultValue={7}
                min={1}
                max={90}
                className="w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-orange-500"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-3 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-black transition active:scale-[0.99] disabled:opacity-50 cursor-pointer shadow-xs"
          >
            {loading ? t("invites.generating_btn") : t("invites.submit_btn")}
          </button>

          {createdUrl && (
            <div className="p-3 rounded-xl bg-amber-100 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/60 space-y-1.5">
              <p className="text-xs font-bold text-amber-900 dark:text-amber-200">
                {t("invites.link_ready")}
              </p>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  readOnly
                  value={createdUrl}
                  className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 select-all font-mono text-slate-800 dark:text-slate-200"
                />
                <button
                  type="button"
                  onClick={() => setQrInviteUrl(createdUrl)}
                  className="px-2.5 py-1.5 text-xs font-bold rounded-lg bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 text-slate-700 dark:text-slate-200 hover:text-orange-600 shrink-0 transition cursor-pointer"
                  title={t("groups.qr_btn")}
                  aria-label={t("groups.qr_btn")}
                >
                  <span className="material-symbols-outlined text-sm leading-none block">qr_code_2</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleCopy(createdUrl, "new-token")}
                  className="px-3 py-1.5 text-xs font-bold rounded-lg bg-orange-600 hover:bg-orange-700 text-white shrink-0 transition cursor-pointer"
                >
                  {copiedToken === "new-token" ? t("invites.copied") : t("invites.copy_link")}
                </button>
              </div>
            </div>
          )}
        </form>
      )}

      {/* Lista de invitaciones existentes */}
      <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
        <h4 className="text-xs font-bold text-slate-600 dark:text-slate-400 flex items-center justify-between">
          <span>{t("invites.registered_links")}</span>
          <button
            type="button"
            onClick={loadInvitations}
            disabled={loadingList}
            className="inline-flex items-center gap-1 text-[11px] text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
          >
            <span className={`material-symbols-outlined text-xs leading-none ${loadingList ? "animate-spin" : ""}`}>
              refresh
            </span>
            <span>{loadingList ? t("invites.refreshing") : t("invites.refresh")}</span>
          </button>
        </h4>

        {loadingList && invitations.length === 0 ? (
          <p className="text-xs text-slate-400 py-4 text-center">{t("invites.loading_invites")}</p>
        ) : invitations.length === 0 ? (
          <div className="p-6 text-center rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-xs text-slate-400 italic">
            {t("invites.no_invites")}
          </div>
        ) : (
          <div className="space-y-2">
            {invitations.map((inv) => {
              const isUsed = inv.usedAt !== null;
              const isExpired = !isUsed && new Date(inv.expiresAt) < now;
              const isActive = !isUsed && !isExpired;

              const fullInviteUrl = typeof window !== "undefined"
                ? `${window.location.origin}/invite/${inv.token}`
                : `/invite/${inv.token}`;

              return (
                <div
                  key={inv.id}
                  className={`p-3 rounded-xl border transition flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
                    isActive
                      ? "border-emerald-500/30 bg-emerald-50/20 dark:bg-emerald-950/10"
                      : isUsed
                      ? "border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/30 opacity-75"
                      : "border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/30 opacity-60"
                  }`}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {isActive && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                          {t("invites.active_badge")}
                        </span>
                      )}
                      {isUsed && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-blue-500/15 text-blue-600 dark:text-blue-400 border border-blue-500/30">
                          {t("invites.used_badge")}
                        </span>
                      )}
                      {isExpired && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-200 dark:bg-slate-800 text-slate-500">
                          {t("invites.expired_badge")}
                        </span>
                      )}

                      <span className="font-mono text-[11px] font-bold text-slate-800 dark:text-slate-200 truncate">
                        {inv.email || t("invites.open_link")}
                      </span>

                      <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 uppercase">
                        {inv.role}
                      </span>
                    </div>

                    <div className="text-[11px] text-slate-400 flex items-center gap-2 flex-wrap">
                      <span>
                        {t("invites.created_by_info", {
                          user: inv.createdByUsername || inv.createdByName || "admin",
                          date: new Date(inv.createdAt).toLocaleDateString(),
                        })}
                      </span>
                      <span>•</span>
                      <span>
                        {isUsed
                          ? inv.usedByUsername || inv.usedByName || inv.usedByEmail
                            ? t("invites.used_by_on", {
                                user: inv.usedByUsername
                                  ? `@${inv.usedByUsername}`
                                  : inv.usedByName || inv.usedByEmail || "",
                                date: new Date(inv.usedAt!).toLocaleDateString(),
                              })
                            : t("invites.used_on", { date: new Date(inv.usedAt!).toLocaleDateString() })
                          : isExpired
                          ? t("invites.expired_on", { date: new Date(inv.expiresAt).toLocaleDateString() })
                          : t("invites.expires_on", { date: new Date(inv.expiresAt).toLocaleDateString() })}
                      </span>
                    </div>
                  </div>

                  {/* Acciones */}
                  <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                    {isActive && (
                      <>
                        <button
                          type="button"
                          onClick={() => setQrInviteUrl(fullInviteUrl)}
                          className="inline-flex items-center justify-center p-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:text-orange-600 transition cursor-pointer"
                          title={t("groups.qr_btn")}
                          aria-label={t("groups.qr_btn")}
                        >
                          <span className="material-symbols-outlined text-xs leading-none">qr_code_2</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopy(fullInviteUrl, inv.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition cursor-pointer"
                          title={t("invites.copy_link")}
                        >
                          <span className="material-symbols-outlined text-xs leading-none">
                            {copiedToken === inv.id ? "check" : "content_copy"}
                          </span>
                          <span>{copiedToken === inv.id ? t("invites.copied_btn") : t("invites.copy_link_btn")}</span>
                        </button>
                      </>
                    )}

                    <button
                      type="button"
                      onClick={() => setInviteToDelete(inv)}
                      disabled={deletingId === inv.id}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/50 text-[11px] font-bold transition cursor-pointer disabled:opacity-40"
                      title={isActive ? t("invites.revoke_btn") : t("invites.delete_btn")}
                    >
                      <span className="material-symbols-outlined text-xs leading-none">delete</span>
                      <span>{deletingId === inv.id ? t("invites.deleting") : isActive ? t("invites.revoke_btn") : t("invites.delete_btn")}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {qrInviteUrl && (
        <InviteQrModal
          isOpen={Boolean(qrInviteUrl)}
          onClose={() => setQrInviteUrl(null)}
          url={qrInviteUrl}
          title={t("invites.title")}
        />
      )}

      <ConfirmDialog
        isOpen={Boolean(inviteToDelete)}
        title={
          inviteToDelete && inviteToDelete.usedAt === null && new Date(inviteToDelete.expiresAt) >= now
            ? t("invites.revoke_btn")
            : t("invites.delete_btn")
        }
        message={
          inviteToDelete
            ? inviteToDelete.usedAt !== null
              ? t("invites.confirm_delete_used")
              : new Date(inviteToDelete.expiresAt) < now
              ? t("invites.confirm_delete_expired")
              : t("invites.confirm_revoke_active")
            : ""
        }
        confirmLabel={
          inviteToDelete && inviteToDelete.usedAt === null && new Date(inviteToDelete.expiresAt) >= now
            ? t("invites.revoke_btn")
            : t("invites.delete_btn")
        }
        cancelLabel={t("common.cancel")}
        onConfirm={() => void confirmDeleteInvite()}
        onCancel={() => setInviteToDelete(null)}
      />
    </div>
  );
}
