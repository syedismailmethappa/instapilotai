import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { Eye, FileText, Plus, Trash2, Upload } from "lucide-react";
import api from "../../services/api";
import {
  Badge,
  Button,
  ChartCard,
  ConfirmationDialog,
  EmptyState,
  IconButton,
  Input,
  LoadingSkeleton,
  Modal,
  PageHeader,
  SearchInput,
  Select,
  Tabs,
  Textarea,
} from "../../components/ui";
import { useToast } from "../../components/ui/ToastContext";

const CATEGORIES = [
  { id: "all", label: "All" },
  { id: "faq", label: "FAQ" },
  { id: "business_info", label: "Business" },
  { id: "product", label: "Products" },
  { id: "policy", label: "Policy" },
  { id: "document", label: "Documents" },
] as const;

type CategoryFilter = (typeof CATEGORIES)[number]["id"];

export default function KnowledgePage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("all");
  const [addOpen, setAddOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("faq");
  const [content, setContent] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [previewItem, setPreviewItem] = useState<any | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; title: string } | null>(null);

  const items = useQuery({
    queryKey: ["knowledge", search],
    queryFn: async () =>
      (await api.get("/knowledge/", { params: { search: search || undefined } })).data.results || [],
  });

  const allItems: any[] = Array.isArray(items.data) ? items.data : [];
  const filteredItems =
    categoryFilter === "all"
      ? allItems
      : allItems.filter((i) => (i.category || i.source_type || "faq") === categoryFilter);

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
      qc.invalidateQueries({ queryKey: ["knowledge"] });
      toast({
        title: "Knowledge source added",
        description: title,
        variant: "success",
      });
      setTitle("");
      setContent("");
      setFile(null);
      setCategory("faq");
      setAddOpen(false);
    },
    onError: (ex: any) => {
      toast({
        title: "Unable to add knowledge entry",
        description: ex.response?.data?.detail || "Please check your input and try again.",
        variant: "error",
      });
    },
  });

  const remove = useMutation({
    mutationFn: (id: string) => api.delete(`/knowledge/${id}/`),
    onSuccess: () => {
      const removedTitle = deleteTarget?.title;
      setDeleteTarget(null);
      qc.invalidateQueries({ queryKey: ["knowledge"] });
      toast({ title: "Knowledge source deleted", description: removedTitle, variant: "success" });
    },
    onError: (ex: any) => {
      toast({
        title: "Unable to delete entry",
        description: ex.response?.data?.detail || "Please try again.",
        variant: "error",
      });
    },
  });

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
      className="mx-auto max-w-[1320px] space-y-6"
    >
      <PageHeader
        title="Knowledge Base"
        description="Store FAQs, products, and business policies in PostgreSQL to ground Gemini AI replies."
        action={
          <Button onClick={() => setAddOpen(true)}>
            <Plus size={15} />
            Add knowledge
          </Button>
        }
      />

      <ChartCard
        title="Knowledge sources"
        subtitle="Entries are indexed for AI reply generation. To revise an entry, add an updated version and remove the old one."
        action={
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search sources…"
            className="w-full sm:w-64"
          />
        }
      >
        <div className="mb-5">
          <Tabs
            layoutId="knowledge-category-tabs"
            active={categoryFilter}
            onChange={setCategoryFilter}
            tabs={CATEGORIES.map((c) => ({
              id: c.id,
              label: c.label,
              count:
                c.id === "all"
                  ? allItems.length
                  : allItems.filter((i) => (i.category || i.source_type || "faq") === c.id).length,
            }))}
          />
        </div>

        {items.isLoading ? (
          <LoadingSkeleton rows={4} />
        ) : filteredItems.length ? (
          <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredItems.map((i: any) => (
              <div
                key={i.id}
                className="group flex flex-col rounded-xl border border-[#E9E8F1] bg-white p-4 transition duration-150 hover:border-[#D4CCFB] hover:shadow-card dark:border-[#2C1F54] dark:bg-[#06040D]/50 dark:hover:border-[#6246EA]/40"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-[#F3F1FE] text-[#6246EA] dark:bg-[#6246EA]/15 dark:text-[#9B8AFB]">
                    <FileText size={17} />
                  </span>
                  <div className="flex items-center gap-1">
                    <IconButton
                      size="sm"
                      label="Preview entry"
                      onClick={() => setPreviewItem(i)}
                    >
                      <Eye size={14} />
                    </IconButton>
                    <IconButton
                      size="sm"
                      label="Delete knowledge source"
                      className="text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:text-rose-400 dark:hover:bg-rose-500/15"
                      onClick={() => setDeleteTarget({ id: i.id, title: i.title })}
                    >
                      <Trash2 size={14} />
                    </IconButton>
                  </div>
                </div>
                <p className="mt-3 truncate text-sm font-semibold text-[#17152C] dark:text-[#F6F3FF]">
                  {i.title}
                </p>
                <div className="mt-1.5">
                  <Badge tone="neutral" className="capitalize">
                    {String(i.category || i.source_type || "faq").replaceAll("_", " ")}
                  </Badge>
                </div>
                <p className="mt-2.5 line-clamp-3 flex-1 text-xs leading-5 text-[#8A7EB0] dark:text-[#A99EC9]">
                  {i.content}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            icon={FileText}
            title={allItems.length ? "No matching sources" : "No knowledge sources yet"}
            description={
              allItems.length
                ? "Try clearing your search or switching category filters."
                : "Add FAQs, policies, or upload text documents so Gemini responds with accurate business information."
            }
            action={
              !allItems.length ? (
                <Button onClick={() => setAddOpen(true)}>
                  <Plus size={15} />
                  Add first source
                </Button>
              ) : undefined
            }
          />
        )}
      </ChartCard>

      {/* Add / Upload Modal */}
      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Add knowledge source"
        description="Paste text content or upload a .txt, .md, .csv, or .json document."
        maxWidth="max-w-lg"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              loading={add.isPending}
              disabled={!title.trim() || (!content.trim() && !file)}
              onClick={() => add.mutate()}
            >
              Save source
            </Button>
          </>
        }
      >
        <div className="space-y-3.5">
          <label className="block text-xs font-medium text-[#17152C] dark:text-[#F6F3FF]">
            <span>Title</span>
            <Input
              className="mt-1.5"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Shipping & returns policy"
            />
          </label>
          <label className="block text-xs font-medium text-[#17152C] dark:text-[#F6F3FF]">
            <span>Category</span>
            <Select
              className="mt-1.5"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              <option value="faq">FAQ</option>
              <option value="business_info">Business Info</option>
              <option value="product">Products & Services</option>
              <option value="policy">Policy</option>
              <option value="document">Document</option>
            </Select>
          </label>
          <label className="block text-xs font-medium text-[#17152C] dark:text-[#F6F3FF]">
            <span>Text content</span>
            <Textarea
              className="mt-1.5"
              rows={5}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Paste FAQs, policies, pricing, or service details…"
            />
          </label>
          <label className="block text-xs font-medium text-[#17152C] dark:text-[#F6F3FF]">
            <span>Or upload document (.txt, .md, .csv, .json)</span>
            <div className="mt-1.5 flex cursor-pointer items-center gap-3 rounded-lg border border-dashed border-[#D8D6E6] bg-[#F7F7FB] px-4 py-3.5 text-xs font-normal text-[#8A7EB0] transition hover:border-[#6246EA] hover:text-[#17152C] dark:border-[#2C1F54] dark:bg-[#06040D] dark:text-[#A99EC9] dark:hover:border-[#9B8AFB]">
              <Upload size={16} className="shrink-0" />
              <span className="truncate">{file ? file.name : "Choose a file"}</span>
              <input
                className="hidden"
                type="file"
                accept=".txt,.md,.csv,.json"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
              />
            </div>
          </label>
        </div>
      </Modal>

      {/* Preview Modal */}
      <Modal
        open={Boolean(previewItem)}
        onClose={() => setPreviewItem(null)}
        title={previewItem?.title || "Knowledge source"}
        description={
          previewItem
            ? String(previewItem.category || previewItem.source_type || "faq").replaceAll("_", " ")
            : undefined
        }
        maxWidth="max-w-lg"
        footer={
          <Button variant="secondary" size="sm" onClick={() => setPreviewItem(null)}>
            Close
          </Button>
        }
      >
        <div className="max-h-[360px] overflow-y-auto rounded-lg border border-[#E9E8F1] bg-[#F7F7FB] p-4 text-xs leading-6 text-[#17152C] whitespace-pre-wrap dark:border-[#2C1F54] dark:bg-[#06040D] dark:text-[#F6F3FF]">
          {previewItem?.content || "No content preview available."}
        </div>
      </Modal>

      {/* Delete Confirmation */}
      <ConfirmationDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && remove.mutate(deleteTarget.id)}
        title="Delete knowledge source"
        description={`Are you sure you want to remove "${deleteTarget?.title || ""}" from the knowledge base?`}
        confirmLabel="Delete source"
        loading={remove.isPending}
      />
    </motion.div>
  );
}
