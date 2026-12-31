using System.Collections.Generic;

namespace VscsStreamdeckBridge
{
    // Serialized as-is to JSON for the Stream Deck plugin, hence the lower-case names.
    // Raise ApiVersion when a change here means both plugins have to be updated together.
    internal class ApiState
    {
        public const int ApiVersion = 2;

        public int apiVersion => ApiVersion;
        public List<ApiLine> lines { get; set; }
        public ApiToggles toggles { get; set; }
    }

    internal class ApiLine
    {
        public string id { get; set; }
        public string name { get; set; }
        public string type { get; set; }
        public string state { get; set; }

        /// <summary>Big text on the VSCS button, e.g. "MUN".</summary>
        public string label { get; set; }

        /// <summary>Small text under it, e.g. "Mungo".</summary>
        public string sublabel { get; set; }

        /// <summary>False when vatSys greys the button out because a call couldn't connect.</summary>
        public bool callable { get; set; }
    }

    internal class ApiToggles
    {
        public bool group { get; set; }
        public bool allSpeaker { get; set; }
        public bool tonesSpeaker { get; set; }
        public bool mute { get; set; }
        public bool atisReceive { get; set; }
    }
}
