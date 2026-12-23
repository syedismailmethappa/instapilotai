import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileText, Plus, Search, Trash2, Upload } from "lucide-react";
import api from "../../services/api";
import PageShell, { Card, Field, inputClass, buttonClass } from "../../components/PageShell";

export default function KnowledgePage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("faq");
  const [content, setContent] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [errorMsg, setErrorMsg] = useState("");

  const items = useQuery({
    queryKey: ["knowledge", search],
    queryFn: async () =>
      (await api.get("/knowledge/", { params: { search: search || undefined } })).data.results || [],
  });

  const add = useMutation({
    mutationFn: async () => {
      if (file) {
        const fd = new FormData();
        fd.append("file", file);
        fd.append("title", title);
        return api.post("/knowledge/upload/", fd);
      }
      return api.post("/knowledge/", { title, content, category });
    },
    onSuccess: () => {
      setErrorMsg("");
      qc.invalidateQueries({ queryKey: ["knowledge"] });
      setTitle("");
      setContent("");
      setFile(null);
    },
    onError: (ex: any) => {
      setErrorMsg(ex.response?.data?.detail || "Unable to add knowledge entry.");
    },
  });

  const remove = useMutation({
    mutationFn: (id: string) => api.delete(`/knowledge/${id}/`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["knowledge"] }),
  });

  return (
    <PageShell
      title="Knowledge base"
      description="Store FAQs, products, and business policies in PostgreSQL to ground Gemini AI replies."
      action={
        <button
          className={buttonClass}
          onClick={() => add.mutate()}
          disabled={!title || (!content && !file) || add.isPending}
        >
          <Plus size={16} />
          {add.isPending ? "Saving…" : "Add knowledge"}
        </button>
      }
    >
      {errorMsg && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          {errorMsg}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[400px_1fr]">
        <Card title="Add knowledge">
          <div className="space-y-3">
            <Field label="Title">
              <input
                className={inputClass}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Shipping & returns policy"
              />
            </Field>
            <Field label="Category">
              <select
                className={inputClass}
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                <option value="faq">FAQ</option>
                <option value="business_info">Business Info</option>
                <option value="product">Products & Services</option>
                <option value="policy">Policy</option>
                <option value="document">Document</option>
              </select>
            </Field>
            <Field label="Text content">
              <textarea
                className={inputClass}
                rows={6}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Paste FAQs, policies, pricing, or service details…"
              />
            </Field>
            <Field label="Or upload text document (.txt, .md, .csv, .json)">
              <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-slate-300 px-4 py-4 text-sm font-normal text-slate-500 hover:border-brand-300 hover:bg-brand-50/30">
                <Upload size={18} />
                {file ? file.name : "Choose a file"}
                <input
                  className="hidden"
                  type="file"
                  accept=".txt,.md,.csv,.json"
                  onChange={(e) => setFile(e.target.files?.[0] || null)}
                />
              </label>
            </Field>
          </div>
        </Card>

        <Card title="Knowledge sources">
          <div className="relative mb-4">
            <Search size={15} className="absolute left-3 top-3 text-slate-400" />
            <input
              className={`${inputClass} pl-9`}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search knowledge base…"
            />
          </div>
          {items.data?.length ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {items.data.map((i: any) => (
                <div
                  key={i.id}
                  className="rounded-2xl border border-slate-200 p-4 dark:border-slate-700"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-50 text-brand-600">
                      <FileText size={17} />
                    </span>
                    <button
                      className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50"
                      onClick={() => {
                        if (confirm(`Delete "${i.title}"?`)) remove.mutate(i.id);
                      }}
                      aria-label="Delete knowledge source"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                  <p className="mt-3 truncate font-bold">{i.title}</p>
                  <p className="mt-1 text-xs capitalize text-slate-500">
                    {String(i.category || i.source_type || "faq").replaceAll("_", " ")}
                  </p>
                  <p className="mt-2 line-clamp-3 text-xs leading-5 text-slate-600 dark:text-slate-300">
                    {i.content}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-10 text-center">
              <FileText className="mx-auto text-slate-300" size={40} />
              <p className="mt-3 text-sm font-semibold">No knowledge sources yet</p>
              <p className="mt-1 text-xs text-slate-500">
                Add FAQs and policies so Gemini responds with accurate business information.
              </p>
            </div>
          )}
        </Card>
      </div>
    </PageShell>
  );
}
