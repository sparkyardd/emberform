"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { db, isConfigured } from "../../../lib/db";

export default function PublicProfile() {
  const { id } = useParams<{ id: string }>();
  const [forms, setForms] = useState<any[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isConfigured) { setForms([]); return; }
    let active = true;
    db.from("form_workspace").select("form_id,custom_slug").eq("owner", id).eq("public_visible", true)
      .then(async ({ data, error: resultError }) => {
        if (!active) return;
        if (resultError) { setError(resultError.message); setForms([]); return; }
        const ids = (data ?? []).map((item) => item.form_id);
        if (!ids.length) { setForms([]); return; }
        const result = await db.from("forms").select("id,data,published,created_at").in("id", ids).eq("published", true).order("created_at", { ascending: false });
        if (!active) return;
        if (result.error) setError(result.error.message);
        setForms((result.data ?? []).map((form) => ({ ...form, slug: (data ?? []).find((item) => item.form_id === form.id)?.custom_slug })));
      });
    return () => { active = false; };
  }, [id]);

  return (
    <main className="public-profile">
      <header className="public-profile-head"><a className="brand" href="/">emberform</a><p>PUBLIC PROFILE</p><h1>Формы автора</h1><span>{id}</span></header>
      {forms === null ? <div className="empty"><span className="spinner" /></div> : forms.length ? (
        <section className="public-profile-grid">{forms.map((form) => <a className="public-profile-card" key={form.id} href={form.slug ? `/p/${form.slug}` : `/f/${form.id}`}><span>{form.data?.questions?.length ?? 0} вопросов</span><h2>{form.data?.title || "Без названия"}</h2><p>{form.data?.about || ""}</p><strong>Открыть <span aria-hidden>↗</span></strong></a>)}</section>
      ) : <div className="empty"><h2>Публичных форм пока нет</h2>{error && <p className="notice error">{error}</p>}</div>}
    </main>
  );
}
