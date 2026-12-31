using System;
using System.Net;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using vatsys;

namespace VscsStreamdeckBridge
{
    /// <summary>Local HTTP server the Stream Deck plugin talks to.</summary>
    internal static class BridgeServer
    {
        private const string Prefix = "http://127.0.0.1:18084/";

        // Every request must carry this header. A web page can't add a custom header to a cross-site
        // request without the server opting in through CORS, which this server never does, so sites
        // open in the user's browser can't read VSCS state or press buttons.
        private const string ClientHeader = "X-VSCS-Bridge";

        private static HttpListener _listener;

        internal static void Start()
        {
            if (_listener != null) return;

            var listener = new HttpListener();
            listener.Prefixes.Add(Prefix);
            try
            {
                listener.Start();
            }
            catch (HttpListenerException ex)
            {
                listener.Close();
                Errors.Add(new Exception($"Stream Deck keys won't work: could not listen on {Prefix} ({ex.Message}). Is another copy of vatSys running?", ex), Plugin.DisplayName);
                return;
            }

            _listener = listener;
            new Thread(ListenLoop) { IsBackground = true, Name = "VscsBridgeHttp" }.Start();
        }

        private static void ListenLoop()
        {
            while (_listener.IsListening)
            {
                HttpListenerContext ctx;
                try
                {
                    ctx = _listener.GetContext();
                }
                catch (Exception ex)
                {
                    if (!_listener.IsListening) return;

                    // One bad connection must not take the bridge down for the rest of the session.
                    if (ex is HttpListenerException)
                    {
                        Thread.Sleep(100);
                        continue;
                    }

                    Errors.Add(ex, Plugin.DisplayName);
                    return;
                }

                ThreadPool.QueueUserWorkItem(_ => Handle(ctx));
            }
        }

        private static void Handle(HttpListenerContext ctx)
        {
            int status = 200;
            object payload;
            try
            {
                payload = Route(ctx.Request);
            }
            catch (BridgeException ex)
            {
                status = ex.Status;
                payload = new { error = ex.Message };
            }
            catch (Exception ex)
            {
                status = 500;
                payload = new { error = ex.Message };
            }

            try
            {
                WriteJson(ctx.Response, status, payload);
            }
            catch
            {
                // The client went away before the reply was sent.
                ctx.Response.Abort();
            }
        }

        private static object Route(HttpListenerRequest request)
        {
            if (string.IsNullOrEmpty(request.Headers[ClientHeader]))
            {
                throw new BridgeException(403, $"Missing {ClientHeader} header. Update the Stream Deck plugin to match this version of the vatSys plugin.");
            }

            var parts = request.Url.AbsolutePath.Split(new[] { '/' }, StringSplitOptions.RemoveEmptyEntries);
            var root = parts.Length > 0 ? parts[0].ToLowerInvariant() : "";

            if (root == "state" && parts.Length == 1)
            {
                RequireMethod(request, "GET");
                return Vscs.GetState();
            }

            if (root == "line" && parts.Length == 3 && parts[2].Equals("toggle", StringComparison.OrdinalIgnoreCase))
            {
                RequireMethod(request, "POST");
                Vscs.PressLine(Uri.UnescapeDataString(parts[1]));
                return new { ok = true };
            }

            if (root == "toggle" && parts.Length == 2)
            {
                RequireMethod(request, "POST");
                Vscs.Toggle(parts[1].ToLowerInvariant());
                return new { ok = true };
            }

            if (root == "open" && parts.Length == 2 && parts[1].Equals("devices", StringComparison.OrdinalIgnoreCase))
            {
                RequireMethod(request, "POST");
                Vscs.OpenAudioSettings();
                return new { ok = true };
            }

            throw new BridgeException(404, "Unknown request.");
        }

        private static void RequireMethod(HttpListenerRequest request, string method)
        {
            if (request.HttpMethod != method) throw new BridgeException(405, $"Use {method} for this request.");
        }

        private static void WriteJson(HttpListenerResponse response, int status, object payload)
        {
            // JavaScriptSerializer isn't thread-safe and requests are handled concurrently.
            var bytes = Encoding.UTF8.GetBytes(new JavaScriptSerializer().Serialize(payload));
            response.StatusCode = status;
            response.ContentType = "application/json; charset=utf-8";
            response.ContentLength64 = bytes.Length;
            response.Close(bytes, false);
        }
    }

    /// <summary>A request the bridge refuses, with the HTTP status to answer with.</summary>
    internal sealed class BridgeException : Exception
    {
        public int Status { get; }

        public BridgeException(int status, string message) : base(message)
        {
            Status = status;
        }
    }
}
