# StreamdeckVSCS

Control the vatSys VSCS panel from an Elgato Stream Deck.

Two parts work together:

- **vatSys plugin** (`VscsStreamdeckBridge.dll`) — runs inside vatSys and exposes VSCS state/actions over a local HTTP bridge (`127.0.0.1:18084`).
- **Stream Deck plugin** (`com.leviticus.streamdeck-vscs`) — polls the bridge and renders/controls VSCS lines on your Stream Deck keys.

## Installing

Needs Stream Deck 7.1 or later.

1. **Before extracting the release zip**, right-click it, choose **Properties**, tick **Unblock** and click OK. Windows marks downloaded files as blocked, and vatSys can't load a blocked plugin.
2. Copy the `StreamdeckVSCS` folder from the zip into your vatSys plugins folder:
   `C:\Program Files (x86)\vatSys\bin\Plugins`
3. Double-click `com.leviticus.streamdeck-vscs.streamDeckPlugin` inside that folder and accept the Stream Deck prompt.

When updating, close vatSys first and always update both plugins together. If their versions don't match, the keys say so.

## Using

Place **VSCS Line** keys wherever you like. There's nothing to set up: they fill down each column, then across, in the same order and with the same names as the buttons in the VSCS (hotlines first, then coldlines). As controllers come and go, keys move along just as they do in the VSCS.

- **More lines than keys?** Put line keys on another Stream Deck page and it carries on where the previous page stopped. Open each page once, in order, so the plugin learns the order. If a page starts at the wrong line, for example after you delete the page before it, select one of its keys and click **Start from the first line here**.
- **Want a key that never moves?** Set it to **Always the same line** and pick the line. It's blank while that controller is offline.

Pressing a key does what clicking the button in the VSCS does: calls, answers or hangs up. If vatSys refuses, the key shows Stream Deck's alert icon.

| Key | Meaning |
| --- | --- |
| Yellow | Hotline, idle |
| Flashing yellow/green | Hotline, ringing |
| Green | Hotline, connected |
| Blue | Coldline, idle |
| Flashing blue/purple | Coldline, ringing |
| Purple | Coldline, connected |
| Dimmed | Can't be called: the controller isn't using vatSys voice, or yours isn't connected |
| VATSYS OFFLINE | vatSys isn't running, or its plugin isn't loaded |

Other keys:

- **VSCS Mute** toggles your mic mute and shows COORD LIVE/MUTE.
- **VSCS Speaker All** toggles "All to Speaker" and lights up yellow when engaged, same as Speaker All on the VSCS setup page.
- **VSCS Devices** opens (or focuses) the vatSys Audio Settings window, same as the DEVICES button in the VSCS.

## Building a release

Run from the repo root (PowerShell):

```powershell
.\build-release.ps1
```

This builds the vatSys bridge (Release), builds and packages the Stream Deck plugin, and assembles `dist\StreamdeckVSCS\` (plus `dist\StreamdeckVSCS-v<version>.zip`) containing the DLL, the `.streamDeckPlugin` file, and install instructions — ready to distribute.

The version is set in both `manifest.json` and `AssemblyInfo.cs`; the script stops if they differ.

Requirements:

- Visual Studio (MSBuild + .NET Framework 4.7.2 targeting pack)
- Node.js 24+
- vatSys installed (or pass `-VatSysDir <path>` if it's somewhere non-standard)

## Development

**vatSys bridge** (`StreamdeckVSCSvatSysPlugin/VscsStreamdeckBridge`): open `VscsStreamdeckBridge.sln` in Visual Studio and build. The project references `vatSys.exe` from the vatSys install directory (override with the `VatSysDir` MSBuild property).

**Stream Deck plugin** (`StreamdeckVSCSPlugin/streamdeck-vscs`):

```bash
npm install
npm run build     # compile to the .sdPlugin/bin folder
npm run watch     # rebuild on change and restart the plugin in Stream Deck
npm run check     # type-check and run the tests
npm run package   # check, build, and produce the .streamDeckPlugin installer file
```

The two plugins talk over a small HTTP API. If you change it in a way that needs both to be updated, raise `ApiVersion` in `Models.cs` and `API_VERSION` in `bridge.ts`.
