using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net;
using System.Reflection;
using System.Windows.Forms;
using Microsoft.Win32;

[assembly: AssemblyTitle("Relay")]
[assembly: AssemblyDescription("Client privato Relay per Windows")]
[assembly: AssemblyCompany("Relay")]
[assembly: AssemblyProduct("Relay")]
[assembly: AssemblyVersion("1.0.0.0")]
[assembly: AssemblyFileVersion("1.0.0.0")]

internal static class Program {
    internal static readonly string InstallDir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "RelayClient");
    internal static readonly string InstalledExe = Path.Combine(InstallDir, "Relay.exe");
    internal static readonly string Config = Path.Combine(InstallDir, "server.txt");
    internal static readonly string DesktopShortcut = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), "Relay.lnk");
    internal static readonly string MenuShortcut = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), "Relay.lnk");
    const string RegistryPath = @"Software\Microsoft\Windows\CurrentVersion\Uninstall\RelayClient";
    [STAThread]
    static int Main(string[] args) {
        if (args.Length > 0 && args[0] == "--self-test") return SelfTest();
        if (args.Length == 2 && args[0] == "--cleanup") { int pid; if (Int32.TryParse(args[1],out pid)) Cleanup(pid); return 0; }
        Application.EnableVisualStyles(); Application.SetCompatibleTextRenderingDefault(false);
        if (args.Length > 0 && args[0]=="--uninstall") { Uninstall(); return 0; }
        bool installed = String.Equals(Path.GetFullPath(Application.ExecutablePath), Path.GetFullPath(InstalledExe), StringComparison.OrdinalIgnoreCase);
        Application.Run(new RelayWindow(installed)); return 0;
    }
    internal static string Normalize(string raw) {
        raw=(raw??"").Trim(); if(raw.Length<1||raw.Length>512) throw new ArgumentException("Inserisci l'indirizzo del server fornito dal tuo amico.");
        Uri u; if(!Uri.TryCreate(raw,UriKind.Absolute,out u)||!u.IsWellFormedOriginalString()||(u.Scheme!="http"&&u.Scheme!="https")||String.IsNullOrEmpty(u.Host)||!String.IsNullOrEmpty(u.UserInfo)||!String.IsNullOrEmpty(u.Query)||!String.IsNullOrEmpty(u.Fragment)||u.AbsolutePath!="/") throw new ArgumentException("Usa un indirizzo come https://relay.esempio.it oppure http://192.168.1.10:8787.");
        if(u.Scheme=="http"&&!LocalNetwork(u.Host)) throw new ArgumentException("Per server su Internet e' richiesto HTTPS. HTTP e' consentito solo nella rete locale fidata.");
        return u.GetLeftPart(UriPartial.Authority);
    }
    static bool LocalNetwork(string name) {
        if(String.Equals(name,"localhost",StringComparison.OrdinalIgnoreCase)) return true;
        IPAddress addr; if(!IPAddress.TryParse(name,out addr))return false; if(IPAddress.IsLoopback(addr))return true;
        byte[] b=addr.GetAddressBytes(); return b.Length==4&&(b[0]==10||b[0]==172&&b[1]>=16&&b[1]<=31||b[0]==192&&b[1]==168||b[0]==100&&b[1]>=64&&b[1]<=127);
    }
    internal static string ReadConfig(){try {return File.Exists(Config)?File.ReadAllText(Config).Trim():"";}catch{return "";}}
    internal static void SaveConfig(string server){Directory.CreateDirectory(InstallDir);File.WriteAllText(Config,server);}
    internal static void Install(string server) {
        Directory.CreateDirectory(InstallDir);
        if(!String.Equals(Application.ExecutablePath,InstalledExe,StringComparison.OrdinalIgnoreCase)) {
            string temp=Path.Combine(InstallDir,"Relay.new.exe");File.Copy(Application.ExecutablePath,temp,true);
            if(File.Exists(InstalledExe)) { try {File.Replace(temp,InstalledExe,null);} catch {try{File.Delete(temp);}catch{} throw new IOException("Chiudi prima Relay, poi riapri l'installer.");} }
            else File.Move(temp,InstalledExe);
        }
        if(server.Length>0)SaveConfig(server);
        CreateShortcut(DesktopShortcut);CreateShortcut(MenuShortcut);
        using(RegistryKey k=Registry.CurrentUser.CreateSubKey(RegistryPath)){ k.SetValue("DisplayName","Relay");k.SetValue("DisplayVersion","1.0.0");k.SetValue("Publisher","Relay");k.SetValue("InstallLocation",InstallDir);k.SetValue("DisplayIcon",InstalledExe);k.SetValue("UninstallString","\""+InstalledExe+"\" --uninstall");k.SetValue("NoModify",1,RegistryValueKind.DWord);k.SetValue("NoRepair",1,RegistryValueKind.DWord); }
    }
    static void CreateShortcut(string path){
        Type shellType=Type.GetTypeFromProgID("WScript.Shell");if(shellType==null)throw new InvalidOperationException("Servizio collegamenti Windows non disponibile.");object shell=Activator.CreateInstance(shellType);object sc=shellType.InvokeMember("CreateShortcut",BindingFlags.InvokeMethod,null,shell,new object[]{path});Type t=sc.GetType();t.InvokeMember("TargetPath",BindingFlags.SetProperty,null,sc,new object[]{InstalledExe});t.InvokeMember("WorkingDirectory",BindingFlags.SetProperty,null,sc,new object[]{InstallDir});t.InvokeMember("Description",BindingFlags.SetProperty,null,sc,new object[]{"Apri Relay"});t.InvokeMember("Save",BindingFlags.InvokeMethod,null,sc,null);
    }
    internal static void OpenServer(string server){
        string url=Normalize(server)+"/app";
        string[] candidates={Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86),@"Microsoft\Edge\Application\msedge.exe"),Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),@"Microsoft\Edge\Application\msedge.exe"),Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),@"Microsoft\Edge\Application\msedge.exe")};
        foreach(string edge in candidates)if(File.Exists(edge)){Process.Start(new ProcessStartInfo(edge,"--app=\""+url+"\" --window-size=1200,800"){UseShellExecute=false,CreateNoWindow=true});return;}
        Process.Start(new ProcessStartInfo(url){UseShellExecute=true});
    }
    static void Uninstall(){
        if(MessageBox.Show("Rimuovere Relay da questo PC? Verranno cancellati collegamenti e indirizzo del server. Account e chat restano sul server del tuo amico.","Relay",MessageBoxButtons.YesNo,MessageBoxIcon.Question)!=DialogResult.Yes)return;
        try { if(File.Exists(DesktopShortcut))File.Delete(DesktopShortcut);if(File.Exists(MenuShortcut))File.Delete(MenuShortcut);Registry.CurrentUser.DeleteSubKeyTree(RegistryPath,false);if(File.Exists(Config))File.Delete(Config);
            string helper=Path.Combine(Path.GetTempPath(),"RelayCleanup-"+Guid.NewGuid().ToString("N")+".exe");File.Copy(Application.ExecutablePath,helper,false);Process.Start(new ProcessStartInfo(helper,"--cleanup "+Process.GetCurrentProcess().Id){UseShellExecute=false,CreateNoWindow=true});
        }catch(Exception e){MessageBox.Show(e.Message,"Relay",MessageBoxButtons.OK,MessageBoxIcon.Warning);}
    }
    static void Cleanup(int pid){try{Process.GetProcessById(pid).WaitForExit(10000);}catch{} try{if(File.Exists(InstalledExe))File.Delete(InstalledExe);if(Directory.Exists(InstallDir)&&Directory.GetFileSystemEntries(InstallDir).Length==0)Directory.Delete(InstallDir);}catch{} }
    static int SelfTest(){try{if(Normalize("http://192.168.1.10:8787")!="http://192.168.1.10:8787")return 1;if(Normalize("https://example.com")!="https://example.com")return 2;string[] bad={"http://example.com","file:///C:/Windows","https://user:pass@example.com","https://example.com/?a=1","https://example.com/other","not a url"};foreach(string x in bad){bool rejected=false;try{Normalize(x);}catch(ArgumentException){rejected=true;}if(!rejected)return 3;}return 0;}catch{return 4;}}
}
internal sealed class RelayWindow:Form{
    readonly bool installed;readonly TextBox field;readonly Label feedback;readonly Button main;
    static readonly Color Bg=Color.FromArgb(24,34,25),Panel=Color.FromArgb(33,48,35),TextColor=Color.FromArgb(236,244,231),Muted=Color.FromArgb(164,188,161),Lime=Color.FromArgb(195,239,138);
    public RelayWindow(bool alreadyInstalled){
        installed=alreadyInstalled;Text=installed?"Relay — Launcher":"Installa Relay";StartPosition=FormStartPosition.CenterScreen;ClientSize=new Size(520,390);FormBorderStyle=FormBorderStyle.FixedDialog;MaximizeBox=false;BackColor=Bg;ForeColor=TextColor;Font=new Font("Segoe UI",10F);AutoScaleMode=AutoScaleMode.Dpi;
        Panel branding=new Panel(){BackColor=Lime,Location=new Point(27,27),Size=new Size(45,45)};branding.Paint+=(sender,e)=>{using(SolidBrush b=new SolidBrush(Color.FromArgb(38,63,36))){e.Graphics.FillRectangle(b,12,15,5,15);e.Graphics.FillRectangle(b,20,9,5,27);e.Graphics.FillRectangle(b,28,13,5,19);}};Controls.Add(branding);
        Controls.Add(LabelAt("relay",new Point(84,27),new Size(240,32),new Font("Segoe UI",20,FontStyle.Bold),TextColor));Controls.Add(LabelAt(installed?"LA TUA CERCHIA":"INSTALLAZIONE PER WINDOWS 11",new Point(86,59),new Size(385,18),new Font("Segoe UI",8.5F,FontStyle.Bold),Muted));
        Controls.Add(LabelAt(installed?"Connettiti ai tuoi amici":"Installa Relay sul PC",new Point(27,92),new Size(466,42),new Font("Segoe UI",23F,FontStyle.Bold),TextColor));
        Controls.Add(LabelAt(installed?"Inserisci l'indirizzo del server privato e avvia la chat.":"Crea un collegamento sul desktop e nel menu Start. Nessun terminale, nessuna installazione di Node.js.",new Point(28,145),new Size(465,45),Font,Muted));
        Controls.Add(LabelAt("Indirizzo server",new Point(28,202),new Size(460,20),new Font("Segoe UI",10F,FontStyle.Bold),TextColor));
        field=new TextBox(){Location=new Point(28,228),Size=new Size(464,30),BackColor=Panel,ForeColor=TextColor,BorderStyle=BorderStyle.FixedSingle,Font=new Font("Segoe UI",12F)};field.Text=Program.ReadConfig();Controls.Add(field);
        feedback=LabelAt(installed?"Chiedi l'indirizzo al gestore del server.":"Puoi inserirlo adesso o al primo avvio.",new Point(28,263),new Size(464,43),new Font("Segoe UI",9F),Muted);Controls.Add(feedback);
        main=new Button(){Text=installed?"Avvia Relay":"Installa Relay",Location=new Point(28,317),Size=new Size(464,47),BackColor=Lime,ForeColor=Color.FromArgb(23,42,20),FlatStyle=FlatStyle.Flat,Font=new Font("Segoe UI",11F,FontStyle.Bold),Cursor=Cursors.Hand};main.FlatAppearance.BorderSize=0;main.FlatAppearance.MouseOverBackColor=Color.FromArgb(217,250,174);main.Click+=MainClick;Controls.Add(main);AcceptButton=main;
    }
    static Label LabelAt(string text,Point loc,Size size,Font font,Color color){return new Label(){Text=text,Location=loc,Size=size,Font=font,ForeColor=color};}
    void MainClick(object sender,EventArgs e){main.Enabled=false;try{string input=field.Text.Trim();string url=input.Length>0?Program.Normalize(input):"";if(installed){if(url.Length==0)throw new ArgumentException("Inserisci l'indirizzo del server.");Program.SaveConfig(url);Program.OpenServer(url);Close();}else{Program.Install(url);MessageBox.Show("Relay è stato installato. Trovi l'icona sul desktop e nel menu Start.","Installazione completata",MessageBoxButtons.OK,MessageBoxIcon.Information);Process.Start(new ProcessStartInfo(Program.InstalledExe){UseShellExecute=true});Close();}}catch(Exception ex){feedback.Text=ex.Message;feedback.ForeColor=Color.FromArgb(248,163,150);}finally{if(!IsDisposed)main.Enabled=true;}}
}
