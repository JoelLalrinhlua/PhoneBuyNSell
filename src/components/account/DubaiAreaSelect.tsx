import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, MapPin, Plus, Search } from 'lucide-react';
import { SERVICE_LOCATIONS, type DubaiArea } from '../../data/dubaiAreas';

interface DubaiAreaSelectProps {
  value: DubaiArea;
  onChange: (area: DubaiArea) => void;
  id?: string;
}

export const DubaiAreaSelect: React.FC<DubaiAreaSelectProps> = ({ value, onChange, id }) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);

  const trimmedQuery = query.trim();

  const filteredAreas = useMemo(() => {
    const q = trimmedQuery.toLowerCase();
    if (!q) return SERVICE_LOCATIONS;
    return SERVICE_LOCATIONS.filter((area) => area.toLowerCase().includes(q));
  }, [trimmedQuery]);

  const hasExactMatch = useMemo(() => {
    if (!trimmedQuery) return true;
    const q = trimmedQuery.toLowerCase();
    return SERVICE_LOCATIONS.some((area) => area.toLowerCase() === q);
  }, [trimmedQuery]);

  useEffect(() => {
    if (!open) return;
    window.requestAnimationFrame(() => searchRef.current?.focus());

    const handleOutsideClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
        setQuery('');
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        id={id}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={`btn-press flex h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-xl border bg-white px-3.5 text-left transition-all duration-200 ${
          open
            ? 'border-[#2095D3] ring-2 ring-[#2095D3]/20'
            : 'border-[#CBD5E1] hover:border-[#2095D3]'
        }`}
      >
        <span className="flex min-w-0 items-center gap-2.5">
          <MapPin className="h-4 w-4 shrink-0 text-[#2095D3]" />
          <span className="truncate text-sm font-semibold text-[#0F172A]">{value}</span>
        </span>
        <ChevronDown
          className={`h-4.5 w-4.5 shrink-0 text-[#64748B] transition-transform duration-200 ${
            open ? 'rotate-180 text-[#2095D3]' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label="City or area"
          className="dropdown-enter shadow-ds-elevated absolute right-0 left-0 z-30 mt-2 overflow-hidden rounded-2xl border border-[#DCE7EE] bg-white"
        >
          <div className="border-b border-[#F1F5F9] p-2">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
              <input
                ref={searchRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && trimmedQuery.length >= 2) {
                    e.preventDefault();
                    onChange(trimmedQuery);
                    setOpen(false);
                    setQuery('');
                  }
                }}
                placeholder="Search or type city / area (UAE, Oman, Qatar...)"
                className="h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] pr-3 pl-8 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#2095D3] focus:bg-white"
              />
            </div>
          </div>

          <div className="max-h-56 overflow-y-auto p-1.5">
            {trimmedQuery.length >= 2 && !hasExactMatch && (
              <button
                type="button"
                role="option"
                aria-selected={false}
                onClick={() => {
                  onChange(trimmedQuery);
                  setOpen(false);
                  setQuery('');
                }}
                className="mb-1 flex w-full cursor-pointer items-center gap-2 rounded-xl bg-[#EFF8FD] px-3 py-2 text-left text-sm font-semibold text-[#0F5C88] transition-colors hover:bg-[#DCEFFA]"
              >
                <Plus className="h-4 w-4 shrink-0 text-[#2095D3]" />
                <span className="truncate">Use &ldquo;{trimmedQuery}&rdquo;</span>
              </button>
            )}

            {filteredAreas.length === 0 ? (
              trimmedQuery.length < 2 ? (
                <p className="px-3 py-4 text-center text-xs text-[#64748B]">
                  Type your city or area name
                </p>
              ) : null
            ) : (
              filteredAreas.map((area) => {
                const active = value === area;
                return (
                  <button
                    key={area}
                    type="button"
                    role="option"
                    aria-selected={active}
                    onClick={() => {
                      onChange(area);
                      setOpen(false);
                      setQuery('');
                    }}
                    className={`flex w-full cursor-pointer items-center justify-between rounded-xl px-3 py-2 text-left text-sm transition-colors ${
                      active
                        ? 'bg-[#F0F8FD] font-bold text-[#0F172A]'
                        : 'font-medium text-[#334155] hover:bg-[#F8FAFC] hover:text-[#0F172A]'
                    }`}
                  >
                    <span>{area}</span>
                    {active && <Check className="check-pop h-4 w-4 shrink-0 text-[#2095D3]" />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
