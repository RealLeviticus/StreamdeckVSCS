import { action } from "@elgato/streamdeck";
import type { VscsState } from "../bridge";
import { PanelToggleAction } from "./panel-toggle";

@action({ UUID: "com.leviticus.streamdeck-vscs.toggle" })
export class VscsMuteAction extends PanelToggleAction {
	protected override readonly target = "mute";

	protected override face({ mute }: VscsState["toggles"]) {
		return { title: "COORD", value: mute ? "MUTE" : "LIVE", engaged: mute };
	}
}
