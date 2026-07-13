import streamDeck, { LogLevel } from "@elgato/streamdeck";

import { VscsDevicesAction } from "./actions/devices";
import { VscsLineAction } from "./actions/line";
import { VscsSpeakerAllAction } from "./actions/speaker-all";
import { VscsToggleAction } from "./actions/toggle";

streamDeck.logger.setLevel(LogLevel.INFO);

// Register VSCS actions.
streamDeck.actions.registerAction(new VscsLineAction());
streamDeck.actions.registerAction(new VscsToggleAction());
streamDeck.actions.registerAction(new VscsSpeakerAllAction());
streamDeck.actions.registerAction(new VscsDevicesAction());

// Finally, connect to the Stream Deck.
streamDeck.connect();
