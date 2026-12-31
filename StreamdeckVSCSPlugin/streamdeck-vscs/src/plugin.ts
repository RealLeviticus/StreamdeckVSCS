import streamDeck from "@elgato/streamdeck";

import { VscsDevicesAction } from "./actions/devices";
import { VscsLineAction } from "./actions/line";
import { VscsMuteAction } from "./actions/mute";
import { VscsSpeakerAllAction } from "./actions/speaker-all";

streamDeck.logger.setLevel("info");

streamDeck.actions.registerAction(new VscsLineAction());
streamDeck.actions.registerAction(new VscsMuteAction());
streamDeck.actions.registerAction(new VscsSpeakerAllAction());
streamDeck.actions.registerAction(new VscsDevicesAction());

await streamDeck.connect();
