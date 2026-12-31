import { action } from "@elgato/streamdeck";
import type { VscsState } from "../bridge";
import { PanelToggleAction } from "./panel-toggle";

@action({ UUID: "com.leviticus.streamdeck-vscs.speaker-all" })
export class VscsSpeakerAllAction extends PanelToggleAction {
	protected override readonly target = "allspeaker";

	protected override face({ allSpeaker }: VscsState["toggles"]) {
		return { title: "SPKR", value: "ALL", engaged: allSpeaker };
	}
}
