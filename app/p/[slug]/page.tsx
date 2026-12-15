"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { db, isConfigured } from "../../../lib/db";

export default function PublicSlugRedirect() {
  const { slug } = useParams<{ slug: string }>();
  const [message, setMessage] = useState("Открываем форму…");
  useEffect(() => {
    if (!isConfigured) { setMessage("Сервис пока не подключён."); return; }
    let active = true;
    db.from("form_workspace").select("form_id").eq("custom_slug", slug).eq("public_visible", true).maybeSingle()
      .then(({ data, error }) => {
        if (!active) return;
        if (error || !data?.form_id) { setMessage("Форма не найдена или больше не опубликована."); return; }
        window.location.replace(`/f/${data.form_id}`);
      });
    return () => { active = false; };
  }, [slug]);
  return <main className="center-state"><a href="/" className="brand">emberform</a><p>{message}</p></main>;
}
