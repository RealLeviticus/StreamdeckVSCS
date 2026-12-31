import { action, type KeyDownEvent, SingletonAction, type WillAppearEvent, type WillDisappearEvent } from "@elgato/streamdeck";
import { openDevices } from "../bridge";
import { panelFace } from "../faces";
import { forgetFace, runPress, setFace } from "../keys";

type NoSettings = Record<string, never>;

@action({ UUID: "com.leviticus.streamdeck-vscs.devices" })
export class VscsDevicesAction extends SingletonAction<NoSettings> {
	override onWillAppear(ev: WillAppearEvent<NoSettings>): void {
		if (!ev.action.isKey()) return;
		void ev.action.setTitle("");
		setFace(ev.action, panelFace("DEVICES", "", false));
	}

	override onWillDisappear(ev: WillDisappearEvent<NoSettings>): void {
		forgetFace(ev.action.id);
	}

	override async onKeyDown(ev: KeyDownEvent<NoSettings>): Promise<void> {
		if ((await runPress(ev.action, openDevices)) && ev.action.isKey()) await ev.action.showOk();
	}
}
