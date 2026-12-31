import { type KeyDownEvent, SingletonAction, type WillAppearEvent, type WillDisappearEvent } from "@elgato/streamdeck";
import { toggleSwitch, type VscsState } from "../bridge";
import { panelFace } from "../faces";
import { forgetFace, runPress, setFace, unavailableFace, vscs } from "../keys";

type NoSettings = Record<string, never>;

/** A key that flips one VSCS switch and shows its current position. */
export abstract class PanelToggleAction extends SingletonAction<NoSettings> {
	protected abstract readonly target: "allspeaker" | "mute";
	protected abstract face(toggles: VscsState["toggles"]): { title: string; value: string; engaged: boolean };

	override onWillAppear(ev: WillAppearEvent<NoSettings>): void {
		const key = ev.action;
		if (!key.isKey()) return;
		void key.setTitle("");
		vscs.subscribe(key.id, ({ status, state }) => {
			if (!state) return setFace(key, unavailableFace(status));
			const { title, value, engaged } = this.face(state.toggles);
			setFace(key, panelFace(title, value, engaged));
		});
	}

	override onWillDisappear(ev: WillDisappearEvent<NoSettings>): void {
		vscs.unsubscribe(ev.action.id);
		forgetFace(ev.action.id);
	}

	override async onKeyDown(ev: KeyDownEvent<NoSettings>): Promise<void> {
		await runPress(ev.action, () => toggleSwitch(this.target));
	}
}
