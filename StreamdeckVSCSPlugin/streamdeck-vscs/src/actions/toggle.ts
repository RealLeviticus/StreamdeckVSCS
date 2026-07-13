import { action, KeyDownEvent, SingletonAction, WillAppearEvent, WillDisappearEvent } from "@elgato/streamdeck";
import { fetchState, toggleSwitch } from "../bridge";
import { panelImage } from "../panel";

const pollers = new Map<string, NodeJS.Timeout>();

@action({ UUID: "com.leviticus.streamdeck-vscs.toggle" })
export class VscsToggleAction extends SingletonAction<Record<string, never>> {
	override async onWillAppear(ev: WillAppearEvent<Record<string, never>>): Promise<void> {
		await this.refresh(ev);
		startPolling(ev.action.id, () => this.refresh(ev));
	}

	override async onKeyDown(ev: KeyDownEvent<Record<string, never>>): Promise<void> {
		try {
			await toggleSwitch("mute");
			await this.refresh(ev);
		} catch (err) {
			await ev.action.setTitle("Error");
			console.error(err);
		}
	}

	override async onWillDisappear(ev: WillDisappearEvent<Record<string, never>>): Promise<void> {
		stopPolling(ev.action.id);
	}

	private async refresh(ev: WillAppearEvent<Record<string, never>> | KeyDownEvent<Record<string, never>>) {
		try {
			const state = await fetchState();
			const muted = !!state.toggles.mute;
			await ev.action.setTitle("");
			await ev.action.setImage(panelImage("COORD", muted ? "MUTE" : "LIVE", muted));
		} catch (err) {
			await ev.action.setTitle("Error");
			console.error(err);
		}
	}
}

function startPolling(context: string, fn: () => void) {
	stopPolling(context);
	pollers.set(
		context,
		setInterval(() => {
			fn();
		}, 1000)
	);
}

function stopPolling(context: string) {
	if (!pollers.has(context)) return;
	clearInterval(pollers.get(context));
	pollers.delete(context);
}
