import { action, KeyDownEvent, SingletonAction, WillAppearEvent } from "@elgato/streamdeck";
import { openDevices } from "../bridge";
import { panelImage } from "../panel";

@action({ UUID: "com.leviticus.streamdeck-vscs.devices" })
export class VscsDevicesAction extends SingletonAction<Record<string, never>> {
	override async onWillAppear(ev: WillAppearEvent<Record<string, never>>): Promise<void> {
		await ev.action.setTitle("");
		await ev.action.setImage(panelImage("DEVICES", "", false));
	}

	override async onKeyDown(ev: KeyDownEvent<Record<string, never>>): Promise<void> {
		try {
			await openDevices();
			await ev.action.showOk();
		} catch (err) {
			await ev.action.showAlert();
			console.error(err);
		}
	}
}
