// Test only: a small Windows program that shows a window with a text field and a password field, and presses keys, moves the mouse and turns
// the wheel through Windows itself (SendInput), noting the exact moment of each. Commands come line by line; each gets one line back.
// Built on the test machine with the compiler that Windows brings: csc /target:exe InputsDriver.cs
using System; using System.Collections.Generic; using System.Diagnostics; using System.Drawing; using System.Globalization; using System.Linq; using System.Runtime.InteropServices; using System.Threading; using System.Windows.Forms;

static class Driver {
  [StructLayout(LayoutKind.Sequential)] struct MOUSE { public int dx, dy; public uint data, flags, time; public IntPtr extra; }
  [StructLayout(LayoutKind.Sequential)] struct KEY { public ushort vk, scan; public uint flags, time; public IntPtr extra; }
  [StructLayout(LayoutKind.Explicit)] struct ANY { [FieldOffset(0)] public MOUSE m; [FieldOffset(0)] public KEY k; }
  [StructLayout(LayoutKind.Sequential)] struct INPUT { public uint type; public ANY u; }
  [DllImport("user32.dll", SetLastError = true)] static extern uint SendInput(uint n, INPUT[] i, int size);
  [DllImport("user32.dll")] static extern uint MapVirtualKey(uint code, uint type);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr w, System.Text.StringBuilder s, int n);
  static string Title(IntPtr w) { var s = new System.Text.StringBuilder(200); GetWindowText(w, s, 200); return "'" + s + "'"; }
  [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
  [DllImport("kernel32.dll")] static extern void GetSystemTimePreciseAsFileTime(out long t);

  static double Now() { return Stopwatch.GetTimestamp() * 1000.0 / Stopwatch.Frequency; }
  static double Wall() { long t; GetSystemTimePreciseAsFileTime(out t); return t / 10000.0 - 11644473600000.0; }
  static string N(double d) { return d.ToString("F4", CultureInfo.InvariantCulture); }
  static double Send(INPUT i) { var a = new[] { i }; double t = Now(); if (SendInput(1, a, Marshal.SizeOf(typeof(INPUT))) != 1) throw new Exception("Windows refused the input: " + Marshal.GetLastWin32Error()); return t; }
  static double Mouse(int dx, int dy, uint flags, int data = 0) { var i = new INPUT { type = 0 }; i.u.m = new MOUSE { dx = dx, dy = dy, flags = flags, data = unchecked((uint)data) }; return Send(i); }
  static readonly int[] Extended = { 0x21, 0x22, 0x23, 0x24, 0x25, 0x26, 0x27, 0x28, 0x2d, 0x2e, 0x5b, 0x5c, 0xa3, 0xa5 };
  static double Key(int vk, bool down) { var i = new INPUT { type = 1 }; i.u.k = new KEY { vk = (ushort)vk, scan = (ushort)MapVirtualKey((uint)vk, 0), flags = (down ? 0u : 2u) | (Extended.Contains(vk) ? 1u : 0u) }; return Send(i); }
  static void Wait(double until) { while (Now() < until) { if (until - Now() > 3) Thread.Sleep(1); else Thread.SpinWait(50); } }

  static Form form; static TextBox text, secret; static T On<T>(Func<T> f) { return (T)form.Invoke(f); }
  static string Do(string[] a) {
    Func<int, int> I = k => int.Parse(a[k], CultureInfo.InvariantCulture);
    switch (a[0]) {
      case "tap": { double d = Key(I(1), true); Wait(d + I(2)); double u = Key(I(1), false); return N(d) + " " + N(u); }                 // tap VK HOLDMS
      case "down": return N(Key(I(1), true)); case "up": return N(Key(I(1), false));
      case "move": { int n = I(1); double step = I(4) / 1000.0, t = Now(); var l = new List<string>(n); for (int i = 0; i < n; i++) { Wait(t + i * step); l.Add(N(Mouse(I(2), I(3), 1))); } return string.Join(" ", l); } // move COUNT DX DY MICROSECONDS
      case "to": { var s = SystemInformation.PrimaryMonitorSize; return N(Mouse((int)Math.Ceiling(I(1) * 65536.0 / s.Width), (int)Math.Ceiling(I(2) * 65536.0 / s.Height), 0x8001)); } // to X Y
      case "click": { double w = Wall(); double d = Mouse(0, 0, 2); Wait(d + I(1)); double u = Mouse(0, 0, 4); return N(d) + " " + N(u) + " " + N(w); } // click HOLDMS
      case "wheel": return N(Mouse(0, 0, 0x800, I(1)));
      case "focus": return On(() => (a[1] == "secret" ? secret : text).Focus()) ? "ok" : "no";
      case "read": return On(() => "[" + text.Text.Replace("\r\n", "|") + "][" + secret.Text + "]");
      case "front": return GetForegroundWindow() == On(() => form.Handle) ? "yes" : "no, but " + Title(GetForegroundWindow());
      case "box": return On(() => { var r = form.RectangleToScreen(form.ClientRectangle); return r.X + " " + r.Y + " " + r.Width + " " + r.Height; });
      case "cpu": { var p = Process.GetProcessById(I(1)); return N(p.TotalProcessorTime.TotalMilliseconds) + " " + N(Now()) + " " + p.WorkingSet64; }
      default: return "unknown";
    }
  }
  /** driver NAME X Y: the body of the window changes from red to green and back at every click on it. */
  [STAThread] static void Main(string[] a) {
    SetProcessDPIAware(); form = new Form { Text = a[0], StartPosition = FormStartPosition.Manual, Location = new Point(int.Parse(a[1]), int.Parse(a[2])), Size = new Size(420, 340), BackColor = Color.FromArgb(200, 40, 40), ShowInTaskbar = true };
    text = new TextBox { Multiline = true, AcceptsReturn = true, Bounds = new Rectangle(10, 10, 380, 60) }; secret = new TextBox { UseSystemPasswordChar = true, Bounds = new Rectangle(10, 80, 380, 24) }; form.Controls.Add(text); form.Controls.Add(secret);
    form.MouseDown += (s, e) => { form.BackColor = form.BackColor.R > 100 ? Color.FromArgb(40, 160, 60) : Color.FromArgb(200, 40, 40); form.Update(); };
    form.Shown += (s, e) => { form.Activate(); Console.WriteLine("window " + form.Handle.ToInt64() + " " + Process.GetCurrentProcess().Id); Console.Out.Flush(); new Thread(() => { string l; while ((l = Console.ReadLine()) != null) { string r; try { r = Do(l.Trim().Split(' ')); } catch (Exception x) { r = "error " + x.Message.Replace("\n", " "); } Console.WriteLine(r); Console.Out.Flush(); } Environment.Exit(0); }) { IsBackground = true, Priority = ThreadPriority.Highest }.Start(); };
    Application.Run(form);
  }
}
