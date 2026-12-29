"use client";

import dynamic from "next/dynamic";
import type { PlaceWithDetails } from "@/lib/actions/places";
import type { CopyTargetSpaceOption } from "../CopyPlaceModal";

const PlaceCommentsThread = dynamic(() =>
  import("../PlaceCommentsThread").then((m) => m.PlaceCommentsThread)
);
const PlacePersonalNotesModal = dynamic(() =>
  import("../PlacePersonalNotesModal").then((m) => m.PlacePersonalNotesModal)
);
const EditPlaceModal = dynamic(() =>
  import("../EditPlaceModal").then((m) => m.EditPlaceModal)
);
const AddToListModal = dynamic(() =>
  import("../AddToListModal").then((m) => m.AddToListModal)
);
const CopyPlaceModal = dynamic(() =>
  import("../CopyPlaceModal").then((m) => m.CopyPlaceModal)
);
const AddToCalendarModal = dynamic(() =>
  import("../AddToCalendarModal").then((m) => m.AddToCalendarModal)
);

interface PlaceCardModalsProps {
  place: PlaceWithDetails;
  currentUserId: string;
  isAdmin: boolean;
  isSpaceAdmin: boolean;
  canEdit: boolean;
  privateNotes: string | null;
  rating: number | null;
  occasionMap: Record<string, { name: string; icon: string }>;
  occasionsList: Array<{ id: string; name: string; icon: string }>;
  availableTags: string[];
  availableSpaces: CopyTargetSpaceOption[];
  showComments: boolean;
  showNotesModal: boolean;
  showAddToListModal: boolean;
  showCopyModal: boolean;
  showCalendarModal: boolean;
  showEditModal: boolean;
  initialOpenAddBranch?: boolean;
  onCloseComments: () => void;
  onCloseNotesModal: () => void;
  onCloseAddToListModal: () => void;
  onCloseCopyModal: () => void;
  onCloseCalendarModal: () => void;
  onCloseEditModal: () => void;
  onOpenNotesModal: () => void;
  onCommentsCountChange: (count: number) => void;
  onPrivateNotesSaved: (notes: string | null) => void;
  onPersonalNotesSave: (newRating: number | null, newNotes?: string | null) => void;
}

export function PlaceCardModals({
  place,
  currentUserId,
  isAdmin,
  isSpaceAdmin,
  canEdit,
  privateNotes,
  rating,
  occasionMap,
  occasionsList,
  availableTags,
  availableSpaces,
  showComments,
  showNotesModal,
  showAddToListModal,
  showCopyModal,
  showCalendarModal,
  showEditModal,
  initialOpenAddBranch = false,
  onCloseComments,
  onCloseNotesModal,
  onCloseAddToListModal,
  onCloseCopyModal,
  onCloseCalendarModal,
  onCloseEditModal,
  onOpenNotesModal,
  onCommentsCountChange,
  onPrivateNotesSaved,
  onPersonalNotesSave,
}: PlaceCardModalsProps) {
  return (
    <>
      {showComments && (
        <PlaceCommentsThread
          placeId={place.id}
          placeName={place.name}
          placeCity={place.city}
          placeAddress={place.address}
          privateNotes={privateNotes}
          personalRating={rating}
          currentUserId={currentUserId}
          isAdmin={isAdmin || isSpaceAdmin}
          groupId={place.groupId ?? null}
          isOpen={showComments}
          onClose={onCloseComments}
          onCommentsCountChange={onCommentsCountChange}
          onPrivateNotesSaved={onPrivateNotesSaved}
          onOpenPrivateNotesModal={onOpenNotesModal}
        />
      )}

      {showNotesModal && (
        <PlacePersonalNotesModal
          placeId={place.id}
          placeName={place.name}
          initialRating={rating}
          initialNotes={privateNotes}
          isOpen={showNotesModal}
          onClose={onCloseNotesModal}
          onSave={onPersonalNotesSave}
        />
      )}

      {showAddToListModal && (
        <AddToListModal
          placeId={place.id}
          placeName={place.name}
          isOpen={showAddToListModal}
          onClose={onCloseAddToListModal}
        />
      )}

      {showCopyModal && (
        <CopyPlaceModal
          placeId={place.id}
          placeName={place.name}
          currentGroupId={place.groupId ?? null}
          availableSpaces={availableSpaces}
          isOpen={showCopyModal}
          onClose={onCloseCopyModal}
        />
      )}

      {showCalendarModal && (
        <AddToCalendarModal
          isOpen={showCalendarModal}
          onClose={onCloseCalendarModal}
          place={{
            name: place.name,
            city: place.city,
            address: place.address,
            googleMapsUrl: place.googleMapsUrl,
            latitude: place.latitude,
            longitude: place.longitude,
            notes: place.notes,
          }}
        />
      )}

      {canEdit && showEditModal && (
        <EditPlaceModal
          place={place}
          occasionsList={
            occasionsList.length > 0
              ? occasionsList
              : Object.entries(occasionMap).map(([id, info]) => ({
                  id,
                  name: info.name,
                  icon: info.icon,
                }))
          }
          availableTags={availableTags}
          isOpen={showEditModal}
          onClose={onCloseEditModal}
          canReassignAuthor={isAdmin || isSpaceAdmin}
          initialOpenAddBranch={initialOpenAddBranch}
        />
      )}
    </>
  );
}
