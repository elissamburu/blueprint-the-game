// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// The palette as a bottom sheet (RF-PLAY-05 on narrow screens, ADR-0008): on a phone the board
// takes the whole width, a tap on a slot selects it (selectSlot) and opens this sheet, and a tap on
// a service places it (placeService), as the slot-first adapter does with the side panel. Nothing
// is dragged (WCAG 2.5.7). It is a modal dialog: the focus moves into it and back to the slot when
// it closes; Esc, the X or a tap outside close it without placing anything. It opens on the sheet
// itself, not on the search box: a focused input would raise the on-screen keyboard over the list.
import type { Category, Service } from "@blueprint/scenario-schema";
import { Button } from "@blueprint/ui/components/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@blueprint/ui/components/dialog";
import { XIcon } from "lucide-react";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { usePaletteBrowser } from "./Palette";

export interface PaletteSheetProps {
  /** Role of the selected slot; the sheet is open while it is not null. */
  role: string | null;
  /** Number of the selected slot, for the title. */
  slotNumber: number | null;
  serviceIds: readonly string[];
  catalog: ReadonlyMap<string, Service>;
  iconSrc: (serviceId: string) => string | undefined;
  categories: readonly Pick<Category, "id" | "name">[];
  placed: ReadonlySet<string>;
  onChoose: (serviceId: string) => void;
  /** Closed without choosing: the selection is released. */
  onCancel: () => void;
  /**
   * Gives the focus back to the slot once it closed: a tap does not always focus the slot, so
   * the element focused before it opened is not a reliable target.
   */
  returnFocus: () => void;
  plainNames?: boolean;
}

export function PaletteSheet({
  role,
  slotNumber,
  serviceIds,
  catalog,
  iconSrc,
  categories,
  placed,
  onChoose,
  onCancel,
  returnFocus,
  plainNames = false,
}: PaletteSheetProps) {
  const { t } = useTranslation("play");
  const contentRef = useRef<HTMLDivElement>(null);
  const chosen = useRef(false);
  // While it slides out the slot is no longer selected: it keeps saying which slot it was for.
  const [shown, setShown] = useState<{ role: string; number: number | null } | null>(null);
  if (role !== null && (shown?.role !== role || shown.number !== slotNumber)) {
    setShown({ role, number: slotNumber });
  }
  // Each opening starts afresh: no search left from the last one.
  const open = role !== null;
  const [wasOpen, setWasOpen] = useState(open);
  const [openings, setOpenings] = useState(0);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setOpenings((count) => count + 1);
  }
  const browser = usePaletteBrowser({
    serviceIds,
    catalog,
    iconSrc,
    categories,
    placed,
    pendingServiceId: null,
    onChoose: (serviceId) => {
      chosen.current = true;
      onChoose(serviceId);
    },
    plainNames,
    draggable: false,
    resetKey: openings,
  });
  const cards = plainNames && serviceIds.some((id) => catalog.get(id)?.type === "concept");

  return (
    <Dialog
      open={open}
      onOpenChange={(open) => {
        if (open) return;
        // Choosing a service closes it too (the slot stops being selected): that is not a cancel.
        if (!chosen.current) onCancel();
        chosen.current = false;
      }}
    >
      <DialogContent
        ref={contentRef}
        data-palette
        data-palette-sheet=""
        tabIndex={-1}
        onOpenAutoFocus={(event) => {
          // A choice closes the sheet from outside (the slot is cleared), and Radix does not call
          // onOpenChange then: the flag is reset here, or the next close would not cancel.
          chosen.current = false;
          event.preventDefault();
          contentRef.current?.focus();
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          returnFocus();
        }}
        showCloseButton={false}
        overlayClassName="bg-black/40"
        className="top-auto bottom-0 left-0 flex max-h-[85dvh] max-w-none translate-x-0 translate-y-0 flex-col gap-0 rounded-t-xl border-x-0 border-b-0 p-0 focus-visible:outline-none motion-reducible data-[state=closed]:zoom-out-100 data-[state=closed]:slide-out-to-bottom data-[state=open]:zoom-in-100 data-[state=open]:slide-in-from-bottom"
      >
        <div className="flex-none border-b px-4 pt-3 pb-4">
          <span aria-hidden className="mx-auto mb-3 block h-1 w-10 rounded-full bg-border" />
          <DialogClose asChild>
            <Button
              variant="ghost"
              size="icon"
              aria-label={t("sheet.close")}
              className="absolute top-2 right-2 size-11"
            >
              <XIcon aria-hidden />
            </Button>
          </DialogClose>
          <DialogTitle className="pr-10 text-lg leading-snug font-bold">
            {t(cards ? "sheet.titleCards" : "sheet.title")}
          </DialogTitle>
          <DialogDescription className="mt-1 text-sm text-muted-foreground">
            {shown !== null &&
              t("sheet.slot", {
                number: shown.number ?? "",
                role: shown.role.trim().replace(/\.+$/, ""),
              })}
          </DialogDescription>
          {browser.search}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {browser.list}
        </div>
      </DialogContent>
    </Dialog>
  );
}
