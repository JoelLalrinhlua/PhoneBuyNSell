import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  HelpCircle,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { subscribeToDataChanges } from '../../lib/storage';
import {
  addFaqItem,
  deleteFaqItem,
  FAQ_STORAGE_KEY,
  listFaqItems,
  moveFaqItem,
  resetDefaultFaqItems,
  updateFaqItem,
  type FaqItem,
} from '../../services/faqService';

interface AdminFaqTabProps {
  onNotify: (message: string) => void;
}

interface DraftFields {
  questionEn: string;
  answerEn: string;
  questionAr: string;
  answerAr: string;
}

const EMPTY_DRAFT: DraftFields = {
  questionEn: '',
  answerEn: '',
  questionAr: '',
  answerAr: '',
};

export const AdminFaqTab: React.FC<AdminFaqTabProps> = ({ onNotify }) => {
  const [items, setItems] = useState<FaqItem[]>(() => listFaqItems());
  const [showAddForm, setShowAddForm] = useState(false);
  const [newDraft, setNewDraft] = useState<DraftFields>(EMPTY_DRAFT);
  const [addError, setAddError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<DraftFields>(EMPTY_DRAFT);
  const [editError, setEditError] = useState<string | null>(null);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    return subscribeToDataChanges([FAQ_STORAGE_KEY], () => {
      setItems(listFaqItems());
    });
  }, []);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    setAddError(null);
    if (!newDraft.questionEn.trim() || !newDraft.answerEn.trim()) {
      setAddError('Both English question and answer are required.');
      return;
    }
    const updated = addFaqItem(newDraft);
    setItems(updated);
    setNewDraft(EMPTY_DRAFT);
    setShowAddForm(false);
    onNotify('Added question to homepage FAQ');
  };

  const handleStartEdit = (item: FaqItem) => {
    setConfirmDeleteId(null);
    setEditError(null);
    setEditingId(item.id);
    setEditDraft({
      questionEn: item.questionEn,
      answerEn: item.answerEn,
      questionAr: item.questionAr,
      answerAr: item.answerAr,
    });
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingId) return;
    setEditError(null);
    if (!editDraft.questionEn.trim() || !editDraft.answerEn.trim()) {
      setEditError('Both English question and answer are required.');
      return;
    }
    const updated = updateFaqItem(editingId, editDraft);
    setItems(updated);
    setEditingId(null);
    onNotify('Saved FAQ changes');
  };

  const handleDelete = (id: string) => {
    if (confirmDeleteId !== id) {
      setConfirmDeleteId(id);
      return;
    }
    const updated = deleteFaqItem(id);
    setItems(updated);
    setConfirmDeleteId(null);
    if (editingId === id) setEditingId(null);
    onNotify('Deleted question from homepage FAQ');
  };

  const handleMove = (id: string, direction: 'up' | 'down') => {
    const updated = moveFaqItem(id, direction);
    setItems(updated);
    onNotify(`Moved question ${direction}`);
  };

  const handleResetDefaults = () => {
    const defaults = resetDefaultFaqItems();
    setItems(defaults);
    setEditingId(null);
    setConfirmDeleteId(null);
    setShowAddForm(false);
    setNewDraft(EMPTY_DRAFT);
    onNotify('Restored default homepage FAQ');
  };

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <section className="flex flex-col justify-between gap-4 rounded-xl border border-[#E4E7EC] bg-white p-5 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#EFF7FC] text-[#0E74B0]">
            <HelpCircle className="h-4.5 w-4.5" strokeWidth={1.5} />
          </span>
          <div>
            <h2 className="font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#111827]">
              Homepage FAQ
            </h2>
            <p className="mt-0.5 text-xs font-normal text-[#6B7280]">
              <span className="font-mono tabular-nums">{items.length}</span> question
              {items.length === 1 ? '' : 's'} shown live on the homepage — edits apply immediately.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleResetDefaults}
            className="btn-press inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[#E4E7EC] bg-white px-3 text-xs font-medium text-[#4B5563] hover:border-[#111827] hover:text-[#111827]"
          >
            <RotateCcw className="h-4 w-4" strokeWidth={1.5} />
            <span>Reset defaults</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setAddError(null);
              setShowAddForm((prev) => !prev);
            }}
            className="btn-press inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-[#0E74B0] px-3.5 text-xs font-medium text-white hover:bg-[#0B5E90]"
          >
            {showAddForm ? (
              <>
                <X className="h-4 w-4" strokeWidth={1.5} />
                <span>Close form</span>
              </>
            ) : (
              <>
                <Plus className="h-4 w-4" strokeWidth={1.5} />
                <span>Add question</span>
              </>
            )}
          </button>
        </div>
      </section>

      {/* Add Question Panel */}
      {showAddForm && (
        <section className="rounded-xl border border-[#BAE0F5] bg-white p-5">
          <h3 className="font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#111827]">
            New FAQ question
          </h3>
          <p className="mt-0.5 text-xs text-[#6B7280]">
            Arabic fields are optional — if left blank, the English text is shown in Arabic view.
          </p>

          <form onSubmit={handleCreate} className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="space-y-3">
                <div>
                  <label
                    htmlFor="faq-new-q-en"
                    className="block text-xs font-medium text-[#4B5563]"
                  >
                    Question (English) *
                  </label>
                  <input
                    id="faq-new-q-en"
                    type="text"
                    value={newDraft.questionEn}
                    onChange={(e) => setNewDraft((d) => ({ ...d, questionEn: e.target.value }))}
                    placeholder="e.g. Can I sell a phone with a cracked screen?"
                    className="mt-1.5 h-10 w-full rounded-lg border border-[#E4E7EC] bg-white px-3 text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0E74B0]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="faq-new-a-en"
                    className="block text-xs font-medium text-[#4B5563]"
                  >
                    Answer (English) *
                  </label>
                  <textarea
                    id="faq-new-a-en"
                    rows={3}
                    value={newDraft.answerEn}
                    onChange={(e) => setNewDraft((d) => ({ ...d, answerEn: e.target.value }))}
                    placeholder="Write a clear, concise answer for sellers..."
                    className="mt-1.5 w-full resize-y rounded-lg border border-[#E4E7EC] bg-white px-3 py-2 text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0E74B0]"
                  />
                </div>
              </div>

              <div className="space-y-3">
                <div>
                  <label
                    htmlFor="faq-new-q-ar"
                    className="block text-xs font-medium text-[#4B5563]"
                  >
                    Question (Arabic — optional)
                  </label>
                  <input
                    id="faq-new-q-ar"
                    type="text"
                    dir="rtl"
                    value={newDraft.questionAr}
                    onChange={(e) => setNewDraft((d) => ({ ...d, questionAr: e.target.value }))}
                    placeholder="السؤال بالعربية (اختياري)"
                    className="mt-1.5 h-10 w-full rounded-lg border border-[#E4E7EC] bg-white px-3 text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0E74B0]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="faq-new-a-ar"
                    className="block text-xs font-medium text-[#4B5563]"
                  >
                    Answer (Arabic — optional)
                  </label>
                  <textarea
                    id="faq-new-a-ar"
                    rows={3}
                    dir="rtl"
                    value={newDraft.answerAr}
                    onChange={(e) => setNewDraft((d) => ({ ...d, answerAr: e.target.value }))}
                    placeholder="الإجابة بالعربية (اختياري)"
                    className="mt-1.5 w-full resize-y rounded-lg border border-[#E4E7EC] bg-white px-3 py-2 text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0E74B0]"
                  />
                </div>
              </div>
            </div>

            {addError && (
              <p className="rounded-lg border border-[#F3C5C5] bg-[#FEF2F2] px-3 py-2 text-xs font-medium text-[#B91C1C]">
                {addError}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setShowAddForm(false);
                  setAddError(null);
                  setNewDraft(EMPTY_DRAFT);
                }}
                className="inline-flex h-9 cursor-pointer items-center rounded-lg border border-[#E4E7EC] bg-white px-3.5 text-xs font-medium text-[#4B5563] hover:text-[#111827]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn-press inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-[#0E74B0] px-4 text-xs font-medium text-white hover:bg-[#0B5E90]"
              >
                <Plus className="h-4 w-4" strokeWidth={1.5} />
                <span>Add to homepage</span>
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Editable FAQ List */}
      <section className="space-y-3">
        {items.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#D1D5DB] bg-white p-10 text-center">
            <p className="text-sm font-medium text-[#111827]">No FAQ questions yet</p>
            <p className="mt-1 text-xs text-[#6B7280]">
              The homepage FAQ section is hidden while empty. Add a question or restore defaults.
            </p>
          </div>
        ) : (
          items.map((item, idx) => {
            const isEditing = editingId === item.id;
            const isConfirmingDelete = confirmDeleteId === item.id;
            const hasArabic = Boolean(item.questionAr.trim() || item.answerAr.trim());

            return (
              <article
                key={item.id}
                className={`rounded-xl border bg-white p-5 transition-colors ${
                  isEditing ? 'border-[#0E74B0]' : 'border-[#E4E7EC]'
                }`}
              >
                {isEditing ? (
                  <form onSubmit={handleSaveEdit} className="space-y-4">
                    <div className="flex items-center justify-between gap-2 border-b border-[#E4E7EC] pb-3">
                      <span className="font-mono text-xs font-semibold text-[#0E74B0] tabular-nums">
                        Editing {String(idx + 1).padStart(2, '0')}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(null);
                          setEditError(null);
                        }}
                        className="cursor-pointer rounded-md p-1 text-[#6B7280] hover:bg-[#F1F3F5] hover:text-[#111827]"
                        aria-label="Cancel editing"
                      >
                        <X className="h-4 w-4" strokeWidth={1.5} />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                      <div className="space-y-3">
                        <div>
                          <label
                            htmlFor={`faq-edit-q-en-${item.id}`}
                            className="block text-xs font-medium text-[#4B5563]"
                          >
                            Question (English) *
                          </label>
                          <input
                            id={`faq-edit-q-en-${item.id}`}
                            type="text"
                            value={editDraft.questionEn}
                            onChange={(e) =>
                              setEditDraft((d) => ({ ...d, questionEn: e.target.value }))
                            }
                            className="mt-1.5 h-10 w-full rounded-lg border border-[#E4E7EC] bg-white px-3 text-sm text-[#111827] focus:border-[#0E74B0]"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor={`faq-edit-a-en-${item.id}`}
                            className="block text-xs font-medium text-[#4B5563]"
                          >
                            Answer (English) *
                          </label>
                          <textarea
                            id={`faq-edit-a-en-${item.id}`}
                            rows={3}
                            value={editDraft.answerEn}
                            onChange={(e) =>
                              setEditDraft((d) => ({ ...d, answerEn: e.target.value }))
                            }
                            className="mt-1.5 w-full resize-y rounded-lg border border-[#E4E7EC] bg-white px-3 py-2 text-sm text-[#111827] focus:border-[#0E74B0]"
                          />
                        </div>
                      </div>

                      <div className="space-y-3">
                        <div>
                          <label
                            htmlFor={`faq-edit-q-ar-${item.id}`}
                            className="block text-xs font-medium text-[#4B5563]"
                          >
                            Question (Arabic — optional)
                          </label>
                          <input
                            id={`faq-edit-q-ar-${item.id}`}
                            type="text"
                            dir="rtl"
                            value={editDraft.questionAr}
                            onChange={(e) =>
                              setEditDraft((d) => ({ ...d, questionAr: e.target.value }))
                            }
                            className="mt-1.5 h-10 w-full rounded-lg border border-[#E4E7EC] bg-white px-3 text-sm text-[#111827] focus:border-[#0E74B0]"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor={`faq-edit-a-ar-${item.id}`}
                            className="block text-xs font-medium text-[#4B5563]"
                          >
                            Answer (Arabic — optional)
                          </label>
                          <textarea
                            id={`faq-edit-a-ar-${item.id}`}
                            rows={3}
                            dir="rtl"
                            value={editDraft.answerAr}
                            onChange={(e) =>
                              setEditDraft((d) => ({ ...d, answerAr: e.target.value }))
                            }
                            className="mt-1.5 w-full resize-y rounded-lg border border-[#E4E7EC] bg-white px-3 py-2 text-sm text-[#111827] focus:border-[#0E74B0]"
                          />
                        </div>
                      </div>
                    </div>

                    {editError && (
                      <p className="rounded-lg border border-[#F3C5C5] bg-[#FEF2F2] px-3 py-2 text-xs font-medium text-[#B91C1C]">
                        {editError}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(null);
                          setEditError(null);
                        }}
                        className="inline-flex h-9 cursor-pointer items-center rounded-lg border border-[#E4E7EC] bg-white px-3.5 text-xs font-medium text-[#4B5563] hover:text-[#111827]"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="btn-press inline-flex h-9 cursor-pointer items-center rounded-lg bg-[#0E74B0] px-4 text-xs font-medium text-white hover:bg-[#0B5E90]"
                      >
                        Save changes
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                    <div className="flex min-w-0 items-start gap-3">
                      <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#F1F3F5] font-mono text-[11px] font-semibold text-[#4B5563] tabular-nums">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#111827]">
                            {item.questionEn}
                          </h3>
                          {hasArabic && (
                            <span className="rounded-md border border-[#BAE0F5] bg-[#EFF7FC] px-1.5 py-0.5 text-[10px] font-semibold text-[#0B6499]">
                              AR
                            </span>
                          )}
                        </div>
                        <p className="mt-1.5 text-xs leading-relaxed text-[#4B5563]">
                          {item.answerEn}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-1.5 sm:justify-end">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleMove(item.id, 'up')}
                        aria-label={`Move question ${idx + 1} up`}
                        className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#E4E7EC] bg-white text-[#4B5563] hover:border-[#0E74B0] hover:text-[#111827] disabled:cursor-not-allowed disabled:opacity-35"
                      >
                        <ArrowUp className="h-3.5 w-3.5" strokeWidth={1.5} />
                      </button>
                      <button
                        type="button"
                        disabled={idx === items.length - 1}
                        onClick={() => handleMove(item.id, 'down')}
                        aria-label={`Move question ${idx + 1} down`}
                        className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#E4E7EC] bg-white text-[#4B5563] hover:border-[#0E74B0] hover:text-[#111827] disabled:cursor-not-allowed disabled:opacity-35"
                      >
                        <ArrowDown className="h-3.5 w-3.5" strokeWidth={1.5} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleStartEdit(item)}
                        className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[#E4E7EC] bg-white px-2.5 text-xs font-medium text-[#111827] hover:border-[#0E74B0]"
                      >
                        <Pencil className="h-3.5 w-3.5 text-[#4B5563]" strokeWidth={1.5} />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(item.id)}
                        className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                          isConfirmingDelete
                            ? 'border-[#DC2626] bg-[#DC2626] text-white'
                            : 'border-[#E4E7EC] bg-white text-[#B91C1C] hover:border-[#F3C5C5] hover:bg-[#FEF2F2]'
                        }`}
                      >
                        <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                        <span>{isConfirmingDelete ? 'Confirm delete' : 'Delete'}</span>
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })
        )}
      </section>
    </div>
  );
};
