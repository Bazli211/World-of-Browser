using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Windows.Forms;

internal static class Launcher
{
    [STAThread]
    private static int Main(string[] args)
    {
        bool verify = args.Length == 1 && args[0] == "--verify";
        try
        {
            string dir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "WorldOfBrowser");
            Directory.CreateDirectory(dir);
#if FRIENDS
            string path = Path.Combine(dir, "Friends.html");
#elif STANDARD
            string path = Path.Combine(dir, "Standard.html");
#else
            string path = Path.Combine(dir, "index.html");
#endif
            string temp = Path.Combine(dir, Path.GetRandomFileName());
            using (Stream src = Assembly.GetExecutingAssembly().GetManifestResourceStream("World.html"))
            using (FileStream dest = new FileStream(temp, FileMode.CreateNew, FileAccess.Write))
                src.CopyTo(dest);
            if (File.Exists(path)) File.Replace(temp, path, null);
            else File.Move(temp, path);
            if (verify) return 0;
            string edge = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), @"Microsoft\Edge\Application\msedge.exe");
            if (File.Exists(edge))
                Process.Start(edge, "--app=\"" + new Uri(path).AbsoluteUri + "\"");
            else Process.Start(new ProcessStartInfo(path) { UseShellExecute = true });
            return 0;
        }
        catch (Exception e)
        {
            if (!verify) MessageBox.Show(e.Message, "World of Browser");
            return 1;
        }
    }
}
