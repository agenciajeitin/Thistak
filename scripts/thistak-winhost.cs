using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Net;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

class ThistakWinHost
{
    [StructLayout(LayoutKind.Sequential)]
    struct RECT { public int Left, Top, Right, Bottom; }

    [StructLayout(LayoutKind.Sequential)]
    struct INPUT
    {
        public uint type;
        public INPUTUNION u;
    }

    [StructLayout(LayoutKind.Explicit)]
    struct INPUTUNION
    {
        [FieldOffset(0)] public KEYBDINPUT ki;
    }

    [StructLayout(LayoutKind.Sequential)]
    struct KEYBDINPUT
    {
        public ushort wVk;
        public ushort wScan;
        public uint dwFlags;
        public uint time;
        public IntPtr dwExtraInfo;
    }

    delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

    [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
    [DllImport("user32.dll")] static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr hWnd);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr hWnd);
    [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);
    [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);
    [DllImport("user32.dll")] static extern bool PrintWindow(IntPtr hWnd, IntPtr hdcBlt, uint nFlags);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);
    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr hWnd);
    [DllImport("user32.dll")] static extern bool SetCursorPos(int X, int Y);
    [DllImport("user32.dll")] static extern void mouse_event(uint dwFlags, int dx, int dy, int dwData, UIntPtr dwExtraInfo);
    [DllImport("user32.dll")] static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);
    [DllImport("user32.dll")] static extern uint SendInput(uint nInputs, INPUT[] pInputs, int cbSize);

    const uint PW_RENDERFULLCONTENT = 0x00000002;
    const uint MOUSEEVENTF_LEFTDOWN = 0x0002;
    const uint MOUSEEVENTF_LEFTUP = 0x0004;
    const uint MOUSEEVENTF_RIGHTDOWN = 0x0008;
    const uint MOUSEEVENTF_RIGHTUP = 0x0010;
    const uint MOUSEEVENTF_MIDDLEDOWN = 0x0020;
    const uint MOUSEEVENTF_MIDDLEUP = 0x0040;
    const uint MOUSEEVENTF_WHEEL = 0x0800;
    const uint KEYEVENTF_KEYUP = 0x0002;
    const uint KEYEVENTF_UNICODE = 0x0004;

    static ImageCodecInfo jpegCodec;

    static ImageCodecInfo GetJpegCodec()
    {
        foreach (var c in ImageCodecInfo.GetImageEncoders())
            if (c.MimeType == "image/jpeg") return c;
        return null;
    }

    static IntPtr FindMainWindow(string procName)
    {
        var pids = new HashSet<uint>();
        try
        {
            foreach (var p in Process.GetProcessesByName(procName))
                pids.Add((uint)p.Id);
        }
        catch { }

        if (pids.Count == 0) return IntPtr.Zero;

        IntPtr best = IntPtr.Zero;
        int bestArea = 0;

        EnumWindows((hWnd, lParam) =>
        {
            if (!IsWindowVisible(hWnd)) return true;
            uint pid;
            GetWindowThreadProcessId(hWnd, out pid);
            if (!pids.Contains(pid)) return true;

            RECT r;
            if (!GetWindowRect(hWnd, out r)) return true;
            int w = r.Right - r.Left;
            int h = r.Bottom - r.Top;
            if (w < 120 || h < 80) return true;

            int area = w * h;
            if (area > bestArea)
            {
                bestArea = area;
                best = hWnd;
            }
            return true;
        }, IntPtr.Zero);

        return best;
    }

    static string GetTitle(IntPtr hWnd)
    {
        var sb = new StringBuilder(256);
        GetWindowText(hWnd, sb, sb.Capacity);
        return sb.ToString();
    }

    static byte[] CaptureWindowJpeg(IntPtr hWnd, long quality, out int width, out int height)
    {
        width = 0;
        height = 0;
        RECT r;
        if (!GetWindowRect(hWnd, out r)) return null;
        int w = r.Right - r.Left;
        int h = r.Bottom - r.Top;
        if (w < 64 || h < 64) return null;

        width = w;
        height = h;

        using (var bmp = new Bitmap(w, h, PixelFormat.Format32bppArgb))
        {
            using (var g = Graphics.FromImage(bmp))
            {
                IntPtr hdc = g.GetHdc();
                try
                {
                    bool ok = PrintWindow(hWnd, hdc, PW_RENDERFULLCONTENT);
                    if (!ok) PrintWindow(hWnd, hdc, 0);
                }
                finally
                {
                    g.ReleaseHdc(hdc);
                }
            }

            // Limita resolução máxima para 1440px de largura para manter 20-30fps fluidos pela rede
            Bitmap toEncode = bmp;
            bool resized = false;
            if (w > 1440)
            {
                int nw = 1440;
                int nh = (int)Math.Round(h * (1440.0 / w));
                var scaled = new Bitmap(nw, nh);
                using (var sg = Graphics.FromImage(scaled))
                {
                    sg.InterpolationMode = System.Drawing.Drawing2D.InterpolationMode.Bilinear;
                    sg.DrawImage(bmp, 0, 0, nw, nh);
                }
                toEncode = scaled;
                resized = true;
            }

            try
            {
                using (var ms = new MemoryStream())
                {
                    var ep = new EncoderParameters(1);
                    ep.Param[0] = new EncoderParameter(System.Drawing.Imaging.Encoder.Quality, quality);
                    toEncode.Save(ms, jpegCodec, ep);
                    return ms.ToArray();
                }
            }
            finally
            {
                if (resized) toEncode.Dispose();
            }
        }
    }

    static void SendUnicodeText(string text)
    {
        if (string.IsNullOrEmpty(text)) return;
        foreach (char ch in text)
        {
            var inputs = new INPUT[2];
            inputs[0].type = 1; // INPUT_KEYBOARD
            inputs[0].u.ki.wScan = ch;
            inputs[0].u.ki.dwFlags = KEYEVENTF_UNICODE;
            inputs[1].type = 1;
            inputs[1].u.ki.wScan = ch;
            inputs[1].u.ki.dwFlags = KEYEVENTF_UNICODE | KEYEVENTF_KEYUP;
            SendInput(2, inputs, Marshal.SizeOf(typeof(INPUT)));
        }
    }

    static string JsonGetString(string json, string key)
    {
        string token = "\"" + key + "\"";
        int idx = json.IndexOf(token, StringComparison.Ordinal);
        if (idx < 0) return null;
        int colon = json.IndexOf(':', idx + token.Length);
        if (colon < 0) return null;
        int q1 = json.IndexOf('"', colon + 1);
        if (q1 < 0) return null;
        int q2 = json.IndexOf('"', q1 + 1);
        if (q2 < 0) return null;
        return json.Substring(q1 + 1, q2 - q1 - 1);
    }

    static double JsonGetDouble(string json, string key, double defVal)
    {
        string token = "\"" + key + "\"";
        int idx = json.IndexOf(token, StringComparison.Ordinal);
        if (idx < 0) return defVal;
        int colon = json.IndexOf(':', idx + token.Length);
        if (colon < 0) return defVal;
        int start = colon + 1;
        while (start < json.Length && (json[start] == ' ' || json[start] == '\t')) start++;
        int end = start;
        while (end < json.Length && (char.IsDigit(json[end]) || json[end] == '.' || json[end] == '-')) end++;
        double val;
        if (double.TryParse(json.Substring(start, end - start), System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out val))
            return val;
        return defVal;
    }

    static void HandleRequest(HttpListenerContext ctx)
    {
        var req = ctx.Request;
        var res = ctx.Response;
        res.AddHeader("Access-Control-Allow-Origin", "*");
        res.AddHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
        res.AddHeader("Access-Control-Allow-Headers", "Content-Type");

        if (req.HttpMethod == "OPTIONS")
        {
            res.StatusCode = 204;
            res.Close();
            return;
        }

        string path = req.Url.AbsolutePath.ToLowerInvariant();
        string proc = (req.QueryString["proc"] ?? "").Trim().ToLowerInvariant();

        try
        {
            if (path == "/health")
            {
                byte[] b = Encoding.UTF8.GetBytes("{\"ok\":true,\"host\":\"thistak-winhost\"}");
                res.ContentType = "application/json";
                res.OutputStream.Write(b, 0, b.Length);
                res.Close();
                return;
            }

            if (path == "/status")
            {
                IntPtr hWnd = FindMainWindow(proc);
                if (hWnd == IntPtr.Zero)
                {
                    byte[] b = Encoding.UTF8.GetBytes("{\"ok\":true,\"running\":false}");
                    res.ContentType = "application/json";
                    res.OutputStream.Write(b, 0, b.Length);
                    res.Close();
                    return;
                }
                RECT r;
                GetWindowRect(hWnd, out r);
                string title = GetTitle(hWnd).Replace("\\", "\\\\").Replace("\"", "\\\"");
                string payload = string.Format(
                    "{{\"ok\":true,\"running\":true,\"title\":\"{0}\",\"width\":{1},\"height\":{2}}}",
                    title, r.Right - r.Left, r.Bottom - r.Top
                );
                byte[] bytes = Encoding.UTF8.GetBytes(payload);
                res.ContentType = "application/json";
                res.OutputStream.Write(bytes, 0, bytes.Length);
                res.Close();
                return;
            }

            if (path == "/stream")
            {
                int fps = 20;
                int.TryParse(req.QueryString["fps"] ?? "20", out fps);
                fps = Math.Max(5, Math.Min(30, fps));
                long quality = 76;
                long.TryParse(req.QueryString["q"] ?? "76", out quality);
                quality = Math.Max(40, Math.Min(92, quality));

                res.ContentType = "multipart/x-mixed-replace; boundary=frame";
                res.SendChunked = true;
                int frameDelayMs = 1000 / fps;

                while (true)
                {
                    IntPtr hWnd = FindMainWindow(proc);
                    if (hWnd == IntPtr.Zero)
                    {
                        Thread.Sleep(400);
                        continue;
                    }
                    if (IsIconic(hWnd)) ShowWindow(hWnd, 9);

                    int w, h;
                    byte[] jpg = CaptureWindowJpeg(hWnd, quality, out w, out h);
                    if (jpg != null && jpg.Length > 0)
                    {
                        byte[] header = Encoding.ASCII.GetBytes(
                            "--frame\r\nContent-Type: image/jpeg\r\nContent-Length: " + jpg.Length + "\r\n\r\n"
                        );
                        byte[] tail = Encoding.ASCII.GetBytes("\r\n");
                        res.OutputStream.Write(header, 0, header.Length);
                        res.OutputStream.Write(jpg, 0, jpg.Length);
                        res.OutputStream.Write(tail, 0, tail.Length);
                        res.OutputStream.Flush();
                    }
                    Thread.Sleep(frameDelayMs);
                }
            }

            if (path == "/input" && req.HttpMethod == "POST")
            {
                string body;
                using (var sr = new StreamReader(req.InputStream, Encoding.UTF8))
                    body = sr.ReadToEnd();

                IntPtr hWnd = FindMainWindow(proc);
                if (hWnd != IntPtr.Zero)
                {
                    if (IsIconic(hWnd)) ShowWindow(hWnd, 9);
                    RECT r;
                    GetWindowRect(hWnd, out r);
                    int w = Math.Max(1, r.Right - r.Left);
                    int h = Math.Max(1, r.Bottom - r.Top);

                    string type = JsonGetString(body, "type") ?? "";
                    double nx = JsonGetDouble(body, "nx", -1);
                    double ny = JsonGetDouble(body, "ny", -1);
                    int btn = (int)JsonGetDouble(body, "button", 0);
                    int deltaY = (int)JsonGetDouble(body, "deltaY", 0);
                    int vk = (int)JsonGetDouble(body, "vk", 0);

                    if (nx >= 0 && ny >= 0)
                    {
                        int sx = r.Left + (int)Math.Round(nx * w);
                        int sy = r.Top + (int)Math.Round(ny * h);
                        SetCursorPos(sx, sy);
                    }

                    if (type == "down")
                    {
                        SetForegroundWindow(hWnd);
                        uint flag = btn == 2 ? MOUSEEVENTF_RIGHTDOWN : (btn == 1 ? MOUSEEVENTF_MIDDLEDOWN : MOUSEEVENTF_LEFTDOWN);
                        mouse_event(flag, 0, 0, 0, UIntPtr.Zero);
                    }
                    else if (type == "up")
                    {
                        uint flag = btn == 2 ? MOUSEEVENTF_RIGHTUP : (btn == 1 ? MOUSEEVENTF_MIDDLEUP : MOUSEEVENTF_LEFTUP);
                        mouse_event(flag, 0, 0, 0, UIntPtr.Zero);
                    }
                    else if (type == "wheel")
                    {
                        SetForegroundWindow(hWnd);
                        mouse_event(MOUSEEVENTF_WHEEL, 0, 0, deltaY > 0 ? -120 : 120, UIntPtr.Zero);
                    }
                    else if (type == "keydown" && vk > 0 && vk < 256)
                    {
                        SetForegroundWindow(hWnd);
                        keybd_event((byte)vk, 0, 0, UIntPtr.Zero);
                    }
                    else if (type == "keyup" && vk > 0 && vk < 256)
                    {
                        keybd_event((byte)vk, 0, KEYEVENTF_KEYUP, UIntPtr.Zero);
                    }
                    else if (type == "text")
                    {
                        SetForegroundWindow(hWnd);
                        string txt = JsonGetString(body, "text");
                        SendUnicodeText(txt);
                    }
                }

                byte[] ok = Encoding.UTF8.GetBytes("{\"ok\":true}");
                res.ContentType = "application/json";
                res.OutputStream.Write(ok, 0, ok.Length);
                res.Close();
                return;
            }

            res.StatusCode = 404;
            res.Close();
        }
        catch
        {
            try { res.Close(); } catch { }
        }
    }

    static void Main(string[] args)
    {
        try { SetProcessDPIAware(); } catch { }
        jpegCodec = GetJpegCodec();

        int port = 4791;
        if (args.Length > 0) int.TryParse(args[0], out port);

        var listener = new HttpListener();
        listener.Prefixes.Add("http://127.0.0.1:" + port + "/");
        listener.Start();
        Console.WriteLine("thistak-winhost listening on http://127.0.0.1:" + port);

        while (true)
        {
            var ctx = listener.GetContext();
            ThreadPool.QueueUserWorkItem(_ => HandleRequest(ctx));
        }
    }
}
