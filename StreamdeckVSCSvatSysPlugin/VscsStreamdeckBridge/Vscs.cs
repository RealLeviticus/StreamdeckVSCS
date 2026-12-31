using System;
using System.Collections.Generic;
using System.Linq;
using System.Reflection;
using System.Windows.Forms;
using vatsys;

namespace VscsStreamdeckBridge
{
    /// <summary>
    /// Reads and drives the vatSys VSCS. Every action follows the same rules as the matching button in
    /// the VSCS window, and throws <see cref="BridgeException"/> if vatSys didn't do what was asked.
    /// </summary>
    internal static class Vscs
    {
        private const BindingFlags AnyStatic = BindingFlags.Static | BindingFlags.Public | BindingFlags.NonPublic;

        // vatSys keeps its voice (Mumble) connection internal, so this is the only way to read it.
        private static readonly PropertyInfo VoiceConnectedProperty =
            typeof(Audio).Assembly.GetType("vatsys.Mumble")?.GetProperty("IsConnected", AnyStatic);

        // Two presses at once must not both act on the same line state.
        private static readonly object ActionLock = new object();

        private static bool _voiceStatusWarned;

        internal static ApiState GetState()
        {
            var voiceConnected = IsVoiceConnected();
            return new ApiState
            {
                lines = InVscsOrder(Audio.VSCSLines).Select(l => ToApiLine(l, voiceConnected)).ToList(),
                toggles = new ApiToggles
                {
                    group = Audio.GroupFrequencies,
                    allSpeaker = Audio.VSCSAllToSpeaker,
                    tonesSpeaker = Audio.VSCSTonesToSpeaker,
                    mute = Audio.MuteInput,
                    atisReceive = Audio.VSCSATISMonitor?.Receive ?? false
                }
            };
        }

        /// <summary>
        /// The order the VSCS Coord page draws its buttons in: hotlines, then coldlines, each sorted by
        /// button text. Uses the same default string comparison as vatSys so ties and symbols sort alike.
        /// </summary>
        internal static IEnumerable<VSCSLine> InVscsOrder(IEnumerable<VSCSLine> lines)
        {
            return lines.OrderBy(TypeOrder).ThenBy(ButtonText);
        }

        private static int TypeOrder(VSCSLine line)
        {
            switch (line.Type)
            {
                case VSCSLineTypes.Hotline: return 0;
                case VSCSLineTypes.Coldline: return 1;
                default: return 2;
            }
        }

        // The text vatSys puts on the button: the sector name, or the callsign split at its underscores.
        private static string ButtonText(VSCSLine line)
        {
            return line.Sector != null ? line.Sector.Name.ToUpperInvariant() : line.Name.Replace('_', '\n');
        }

        private static ApiLine ToApiLine(VSCSLine line, bool voiceConnected)
        {
            var text = ButtonText(line).Split(new[] { '\n' }, 2);
            return new ApiLine
            {
                id = LineId(line),
                name = line.Name,
                type = line.Type.ToString(),
                state = line.State.ToString(),
                label = text[0],
                sublabel = line.Sector != null ? line.Sector.FullName : (text.Length > 1 ? text[1].Replace('\n', ' ') : ""),
                callable = voiceConnected && line.ATC != null && line.ATC.Mumble
            };
        }

        // A controller can have both a hotline and a coldline, so the type is part of the id.
        private static string LineId(VSCSLine line)
        {
            return $"{line.Name}_{line.Type}".Replace(' ', '_');
        }

        /// <summary>Calls, answers or hangs up, depending on what the line is doing now.</summary>
        internal static void PressLine(string id)
        {
            lock (ActionLock)
            {
                var line = Audio.VSCSLines.FirstOrDefault(l => string.Equals(LineId(l), id, StringComparison.OrdinalIgnoreCase));
                if (line == null) throw new BridgeException(404, "That line is no longer available.");

                switch (line.State)
                {
                    case VSCSLineStates.Open:
                    case VSCSLineStates.Outbound:
                        Audio.HangUp(line);
                        if (line.State != VSCSLineStates.Closed) throw Refused(line);
                        break;

                    case VSCSLineStates.Inbound:
                        RequireVoice(line);
                        Audio.Answer(line);
                        if (line.State != VSCSLineStates.Open) throw Refused(line);
                        break;

                    default:
                        RequireVoice(line);
                        Audio.Call(line);
                        if (line.State == VSCSLineStates.Closed) throw Refused(line);
                        break;
                }
            }
        }

        // vatSys marks a line as calling before it checks that the call can be made, so without these
        // checks the line stays stuck on "calling" and looks live when nobody was ever rung.
        private static void RequireVoice(VSCSLine line)
        {
            if (!Network.IsConnected) throw new BridgeException(409, "Not connected to the network.");
            if (line.ATC == null || !line.ATC.Mumble) throw new BridgeException(409, $"{line.Name} isn't using vatSys voice.");
            if (!IsVoiceConnected()) throw new BridgeException(409, "vatSys voice isn't connected.");
        }

        private static BridgeException Refused(VSCSLine line)
        {
            return new BridgeException(409, $"vatSys didn't change the line to {line.Name}. Another line to them may already be open.");
        }

        private static bool IsVoiceConnected()
        {
            if (VoiceConnectedProperty != null) return (bool)VoiceConnectedProperty.GetValue(null, null);

            // A future vatSys may move this. Say so once, and keep calls working: the check that the
            // other controller has vatSys voice still applies.
            if (!_voiceStatusWarned)
            {
                _voiceStatusWarned = true;
                Errors.Add(new Exception("This version of vatSys doesn't expose its voice status, so Stream Deck keys can't tell when your own voice is disconnected."), Plugin.DisplayName);
            }
            return true;
        }

        internal static void Toggle(string key)
        {
            lock (ActionLock)
            {
                switch (key)
                {
                    case "group":
                        if (!Network.Me.IsRealATC) throw new BridgeException(409, "Group is only available when controlling.");
                        Audio.GroupFrequencies = !Audio.GroupFrequencies;
                        break;
                    case "allspeaker":
                        Audio.VSCSAllToSpeaker = !Audio.VSCSAllToSpeaker;
                        break;
                    case "tonesspeaker":
                        Audio.VSCSTonesToSpeaker = !Audio.VSCSTonesToSpeaker;
                        break;
                    case "mute":
                        Audio.MuteInput = !Audio.MuteInput;
                        break;
                    case "atis":
                        var atis = Audio.VSCSATISMonitor;
                        if (atis == null) throw new BridgeException(409, "No ATIS to monitor.");
                        atis.Receive = !atis.Receive;
                        break;
                    default:
                        throw new BridgeException(404, "Unknown toggle.");
                }
            }
        }

        /// <summary>
        /// Same as the VSCS "Devices" button: show or focus the Audio Settings window. vatSys keeps the
        /// window internal, so this needs reflection, and form work has to run on the GUI thread.
        /// </summary>
        internal static void OpenAudioSettings()
        {
            var windowField = typeof(MMI).GetField("AudioSettingsWindow", AnyStatic);
            var mainFormField = typeof(MMI).GetField("MainForm", AnyStatic);
            if (windowField == null || mainFormField == null)
            {
                throw new BridgeException(501, "This version of vatSys doesn't expose the Audio Settings window.");
            }

            MMI.InvokeOnGUI(() =>
            {
                try
                {
                    var owner = mainFormField.GetValue(null) as IWin32Window;
                    var window = windowField.GetValue(null) as Form;
                    if (window == null || window.IsDisposed)
                    {
                        window = (Form)Activator.CreateInstance(windowField.FieldType, true);
                        windowField.SetValue(null, window);
                    }

                    if (window.Visible) window.BringToFront();
                    else window.Show(owner);
                    window.Focus();
                }
                catch (Exception ex)
                {
                    Errors.Add(ex, Plugin.DisplayName);
                }
            });
        }
    }
}
