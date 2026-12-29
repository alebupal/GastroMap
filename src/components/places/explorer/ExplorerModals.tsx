"use client";

import dynamic from "next/dynamic";
import type { PlaceWithDetails } from "@/lib/actions/places";
import type { QuickPlaceNoteItem } from "@/lib/actions/quick-notes";
import type { ParsedQuickNoteAiSuggestion } from "@/lib/actions/ai";

const RandomPickerModal = dynamic(() =>
  import("../RandomPickerModal").then((m) => m.RandomPickerModal)
);
const ExportImportModal = dynamic(() =>
  import("../ExportImportModal").then((m) => m.ExportImportModal)
);
const ComparePlacesModal = dynamic(() =>
  import("../ComparePlacesModal").then((m) => m.ComparePlacesModal)
);
const CommandPalette = dynamic(() =>
  import("@/components/ui/CommandPalette").then((m) => m.CommandPalette)
);
const QuickNotesModal = dynamic(() =>
  import("../QuickNotesModal").then((m) => m.QuickNotesModal)
);
const BulkAddToListModal = dynamic(() =>
  import("../BulkAddToListModal").then((m) => m.BulkAddToListModal)
);
const GroupPollsModal = dynamic(() =>
  import("@/components/groups/GroupPollsModal").then((m) => m.GroupPollsModal)
);

interface ExplorerModalsProps {
  placesData: PlaceWithDetails[];
  filteredPlaces: PlaceWithDetails[];
  occasionsList: Array<{ id: string; name: string; icon: string; placesCount?: number }>;
  occasionMap: Record<string, { name: string; icon: string }>;
  workspaceMode: "group" | "personal" | "all";
  isAdmin: boolean;
  canUsePolls: boolean;
  selectedCities: string[];
  activeFilterCriteria: {
    textSearch: string;
    selectedCountries: string[];
    selectedCities: string[];
    selectedTowns: string[];
    selectedOccasions: string[];
    selectedTags: string[];
    selectedPrices: string[];
  };
  quickNotes: QuickPlaceNoteItem[];
  isQuickNotesOpen: boolean;
  isRandomModalOpen: boolean;
  isExportImportOpen: boolean;
  isBulkAddListOpen: boolean;
  isCompareOpen: boolean;
  compareIds: string[];
  isPollsOpen: boolean;
  initialPollId: string | null;
  pollPreselectedIds: string[];
  isCommandPaletteOpen: boolean;
  onCloseQuickNotes: () => void;
  onQuickNotesChange: (next: QuickPlaceNoteItem[]) => void;
  onCompleteQuickNote: (
    note: QuickPlaceNoteItem,
    aiSuggestion?: ParsedQuickNoteAiSuggestion
  ) => void;
  onCloseRandom: () => void;
  onCloseExportImport: () => void;
  onCloseBulkAddList: () => void;
  onCloseCompare: () => void;
  onRemoveComparePlace: (id: string) => void;
  onClearCompareAll: () => void;
  onClosePolls: () => void;
  onOpenPollsCountChange: (count: number) => void;
  onSendToPoll: (ids: string[]) => void;
  onCloseCommandPalette: () => void;
  onSelectOnMap: (id: string) => void;
  onSelectInList: (id: string) => void;
  onOpenRandom: () => void;
  onOpenAssistant: () => void;
  onOpenExportImport: () => void;
}

export function ExplorerModals({
  placesData,
  filteredPlaces,
  occasionsList,
  occasionMap,
  workspaceMode,
  isAdmin,
  canUsePolls,
  selectedCities,
  activeFilterCriteria,
  quickNotes,
  isQuickNotesOpen,
  isRandomModalOpen,
  isExportImportOpen,
  isBulkAddListOpen,
  isCompareOpen,
  compareIds,
  isPollsOpen,
  initialPollId,
  pollPreselectedIds,
  isCommandPaletteOpen,
  onCloseQuickNotes,
  onQuickNotesChange,
  onCompleteQuickNote,
  onCloseRandom,
  onCloseExportImport,
  onCloseBulkAddList,
  onCloseCompare,
  onRemoveComparePlace,
  onClearCompareAll,
  onClosePolls,
  onOpenPollsCountChange,
  onSendToPoll,
  onCloseCommandPalette,
  onSelectOnMap,
  onSelectInList,
  onOpenRandom,
  onOpenAssistant,
  onOpenExportImport,
}: ExplorerModalsProps) {
  return (
    <>
      {isQuickNotesOpen && (
        <QuickNotesModal
          notes={quickNotes}
          onClose={onCloseQuickNotes}
          onNotesChange={onQuickNotesChange}
          onCompleteNote={onCompleteQuickNote}
        />
      )}

      {isRandomModalOpen && (
        <RandomPickerModal
          isOpen={isRandomModalOpen}
          onClose={onCloseRandom}
          places={filteredPlaces}
          occasionsList={occasionsList}
          onSelectOnMap={onSelectOnMap}
          onSelectInList={onSelectInList}
          canSendToPoll={workspaceMode !== "personal"}
          onSendToPoll={onSendToPoll}
        />
      )}

      {isExportImportOpen && (
        <ExportImportModal
          isOpen={isExportImportOpen}
          onClose={onCloseExportImport}
          places={filteredPlaces}
        />
      )}

      {isBulkAddListOpen && (
        <BulkAddToListModal
          isOpen={isBulkAddListOpen}
          onClose={onCloseBulkAddList}
          places={filteredPlaces}
          suggestedListName={selectedCities.length === 1 ? selectedCities[0] : ""}
          activeFilterCriteria={activeFilterCriteria}
        />
      )}

      {isCompareOpen && (
        <ComparePlacesModal
          isOpen={isCompareOpen}
          onClose={onCloseCompare}
          places={placesData.filter((p) => compareIds.includes(p.id))}
          occasionMap={occasionMap}
          onRemovePlace={onRemoveComparePlace}
          onSelectOnMap={onSelectOnMap}
          onClearAll={onClearCompareAll}
          canCreatePoll={workspaceMode !== "personal"}
          onCreatePoll={(selected) => {
            const ids = selected.filter((p) => Boolean(p.groupId)).map((p) => p.id);
            onSendToPoll(ids);
          }}
        />
      )}

      {canUsePolls && isPollsOpen && (
        <GroupPollsModal
          isOpen={isPollsOpen}
          onClose={onClosePolls}
          places={placesData}
          initialPollId={initialPollId}
          preselectedPlaceIds={pollPreselectedIds}
          onSelectPlace={onSelectOnMap}
          onOpenPollsCountChange={onOpenPollsCountChange}
        />
      )}

      {isCommandPaletteOpen && (
        <CommandPalette
          isOpen={isCommandPaletteOpen}
          onClose={onCloseCommandPalette}
          places={placesData}
          isAdmin={isAdmin}
          onSelectPlaceOnMap={onSelectOnMap}
          onSelectPlaceInList={onSelectInList}
          onOpenRandom={onOpenRandom}
          onOpenAssistant={onOpenAssistant}
          onOpenExportImport={onOpenExportImport}
        />
      )}
    </>
  );
}
