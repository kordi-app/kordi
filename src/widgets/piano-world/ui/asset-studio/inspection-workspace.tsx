"use client";

import { FishGallery, type FishPlateSource } from "./asset-library";
import type { StudioCopy } from "./copy";
import { CameraPanel, EquipmentPanel } from "./inspection-panels";
import { InspectionPreview } from "./inspection-preview";
import { ObjectInspector, SceneList } from "./object-editor";
import type { InspectionSession } from "./use-inspection-session";

export function InspectionWorkspace({ copy, session, fishPlateSource }: {
  copy: StudioCopy;
  session: InspectionSession;
  fishPlateSource?: FishPlateSource;
}) {
  const { library, selection, preview, equipment } = session;
  if (library.galleryOpen) return <FishGallery copy={copy} name={library.fishName} plateSource={fishPlateSource}
    onBack={library.toggleGallery} onPick={library.chooseFish} />;

  const { asset, id } = preview;
  const { nodes, editTarget, selectedNode, transform, chooseObject, focusSelection, resetSelection, changeCoordinate } = selection;
  return <>
    <InspectionPreview copy={copy} preview={preview} selection={selection} />
    <SceneList key={`${asset.kind}:${asset.kind === "character" ? "character" : id}`} copy={copy} nodes={nodes} selection={editTarget}
      onSelect={chooseObject} className="lg:col-start-1 lg:row-start-2" />
    <div className="min-w-0 space-y-4 lg:col-start-3 lg:row-span-2 lg:row-start-1">
      <ObjectInspector copy={copy} node={selectedNode} selection={editTarget} transform={transform} onSelect={chooseObject}
        onFocus={focusSelection} onReset={resetSelection} onChange={changeCoordinate} />
      {library.item.kind === "character" && <EquipmentPanel copy={copy} equipment={equipment} />}
      <CameraPanel copy={copy} preview={preview} />
    </div>
  </>;
}
