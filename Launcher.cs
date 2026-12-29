using System;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Net;
using System.Drawing;
using System.Diagnostics;
using System.Reflection;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using System.Security.Cryptography;

[assembly: AssemblyTitle("镜织")]
[assembly: AssemblyDescription("镜织 · 本地视频粗剪")]
[assembly: AssemblyProduct("FrameWeave")]
[assembly: AssemblyVersion("1.0.0.0")]

static class Launcher {
    static readonly string Home = Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"FrameWeave");
    static readonly string Cache = Path.Combine(Home,".cache");
    static readonly string Engine = Path.Combine(Home,"engine");
    static readonly string Model = Path.Combine(Engine,"model");
    static readonly string Bin = Path.Combine(Home,"bin");
    static readonly string Entry = Path.Combine(Bin,"FrameWeave.exe");
    const string GH = "https://github.com/";
    const string HF = "https://huggingface.co/i-dj/chinese-clip-onnx/resolve/18ab3f78a52163f81ecdb700f2d26eb3a01b3b7b/chinese-clip-vit-b-16/";
    const string Mirror = GH+"woxiao498/FrameWeave/releases/download/v1.0.0/";
    const int Block = 4 * 1024 * 1024;
    class Part {
        public string Name, Label, Sum, Url, Backup;
        public long Size;
        public Func<bool> Ready;
        public Action<string> Install;
        public Part(string name, string label, long size, string sum, string url, Func<bool> ready, Action<string> install, string backup=null) {
            Name=name; Label=label; Size=size; Sum=sum; Url=url; Ready=ready; Install=install; Backup=backup;
        }
    }
    static string Hash(string file) {
        using(var s=File.OpenRead(file)) using(var sha=SHA256.Create())
            return BitConverter.ToString(sha.ComputeHash(s)).Replace("-","").ToLowerInvariant();
    }
    static Part ModelFile(string name,string label,long size,string hash) {
        string file=Path.Combine(Model,name);
        return new Part(name,label,size,hash,Mirror+name,()=>File.Exists(file)&&new FileInfo(file).Length==size&&Hash(file)==hash,tmp=>{
            if(File.Exists(file))throw new IOException("模型内容与预期不符，请先将其移出目录再重试。\n"+file);
            File.Move(tmp,file);
        },HF+name+"?download=true");
    }
    static readonly Part[] Parts = {
        new Part("electron.zip","桌面运行环境",158598101,"995589212d0daceb6e37e828dcc565765c343aba9bf2b7acbc4f912c8b1be3b3",
            GH+"electron/electron/releases/download/v45.8.2/electron-v45.8.2-win32-x64.zip",
            ()=>File.Exists(Entry)&&File.Exists(Path.Combine(Bin,"resources.pak")),InstallElectron),
        new Part("ffmpeg.zip","视频工具",114768076,"60f467265b1e312373dbcd92200c2618a74850f98d3d078e94296bb3fa2047ba",
            GH+"GyanD/codexffmpeg/releases/download/9.0.2/ffmpeg-9.0.2-essentials_build.zip",
            ()=>File.Exists(Path.Combine(Engine,"ffmpeg.exe"))&&File.Exists(Path.Combine(Engine,"ffprobe.exe")),InstallVideo),
        ModelFile("visual.onnx","画面模型",344958414,"411673a1bfcc3be93e88a1cff20efdbc00fbe4643151a49a9621dfc0d0fa3f5a"),
        ModelFile("text.onnx","中文模型",408498740,"9374b34d74a1a78a1c94d965ad1406a69993099787703e18e98e278f1e52b272")
    };
    static void Extract(ZipArchiveEntry entry,string target) {
        Directory.CreateDirectory(Path.GetDirectoryName(target));
        string tmp=target+".fw-part";
        using(var input=entry.Open())using(var output=File.Create(tmp))input.CopyTo(output);
        if(File.Exists(target)) {
            if(Hash(tmp)!=Hash(target))throw new IOException("运行文件与安装包不同，请解压到新目录。\n"+target);
            File.Delete(tmp);
        }else File.Move(tmp,target);
    }
    static void InstallVideo(string file) {
        using(var zip=ZipFile.OpenRead(file))
            foreach(string exe in new[]{"ffprobe.exe","ffmpeg.exe"})
                Extract(zip.Entries.Single(e=>e.FullName.EndsWith("/bin/"+exe)),Path.Combine(Engine,exe));
    }
    static void InstallElectron(string file) {
        using(var zip=ZipFile.OpenRead(file)) {
            foreach(var e in zip.Entries) {
                if(e.Name==""||e.FullName=="electron.exe"||e.FullName=="resources/default_app.asar")continue;
                var target=Path.GetFullPath(Path.Combine(Bin,e.FullName));
                if(!target.StartsWith(Bin+Path.DirectorySeparatorChar,StringComparison.OrdinalIgnoreCase))
                    throw new IOException("运行环境路径异常");
                Extract(e,target);
            }
            Extract(zip.GetEntry("electron.exe"),Entry);
        }
    }
    static void Fetch(string url,string file,long start,long end,long size,CancellationToken cancel) {
        var r=(HttpWebRequest)WebRequest.Create(url);
        r.UserAgent="FrameWeave/1.0"; r.AddRange(start,end); r.Timeout=50000; r.ReadWriteTimeout=45000;
        using(cancel.Register(r.Abort))
        using(var response=(HttpWebResponse)r.GetResponse()) {
            if(response.StatusCode!=HttpStatusCode.PartialContent ||
               response.Headers["Content-Range"]!="bytes "+start+"-"+end+"/"+size)
                throw new IOException("下载站没有返回指定的文件区间");
            using(var input=response.GetResponseStream())using(var output=File.Create(file)) {
                input.CopyTo(output);
                if(output.Length!=end-start+1)throw new IOException("下载长度不完整");
            }
        }
    }
    static void Download(Part part,Action<string,int> show,CancellationToken cancel) {
        string target=Path.Combine(Cache,part.Name);
        int total=(int)((part.Size+Block-1)/Block),done=0;
        string[] chunks=Enumerable.Range(0,total).Select(i=>target+"."+i).ToArray();
        show(part.Label,0);
        Parallel.For(0,total,new ParallelOptions {MaxDegreeOfParallelism=5,CancellationToken=cancel},i=>{
            long start=(long)i*Block, end=Math.Min(part.Size-1,start+Block-1);
            string piece=chunks[i];
            if(!File.Exists(piece)||new FileInfo(piece).Length!=end-start+1){
                for(int attempt=0;;attempt++) {
                    cancel.ThrowIfCancellationRequested();
                    try {
                        Fetch(part.Backup!=null && attempt%2==1?part.Backup:part.Url,piece+".tmp",start,end,part.Size,cancel);
                        if(File.Exists(piece))File.Delete(piece);
                        File.Move(piece+".tmp",piece);
                        break;
                    }catch(Exception) {
                        cancel.ThrowIfCancellationRequested();
                        if(attempt>=4)throw;
                        Thread.Sleep(700*(attempt+1));
                    }
                }
            }
            show(part.Label,Interlocked.Increment(ref done)*98/total);
        });
        cancel.ThrowIfCancellationRequested();
        show("校验"+part.Label,99);
        using(var output=File.Create(target))foreach(var file in chunks)using(var input=File.OpenRead(file))input.CopyTo(output);
        if(Hash(target)!=part.Sum) {
            foreach(var file in chunks)File.Delete(file);
            File.Delete(target);
            throw new IOException("下载校验失败，未安装该文件。请重新运行。");
        }
        part.Install(target);
        foreach(var file in chunks)File.Delete(file);
        if(File.Exists(target))File.Delete(target);
        show(part.Label,100);
    }
    static void Prepare(Action<string,int> show,CancellationToken cancel) {
        ServicePointManager.SecurityProtocol=SecurityProtocolType.Tls12;
        ServicePointManager.DefaultConnectionLimit=10;
        Directory.CreateDirectory(Cache);
        using(var gate=File.Open(Path.Combine(Cache,"setup.lock"),FileMode.OpenOrCreate,FileAccess.Write,FileShare.None)) {
            foreach(var p in Parts)if(!p.Ready()) {
                cancel.ThrowIfCancellationRequested();
                Download(p,show,cancel);
            }
        }
    }
    static void Run() {
        var info=new ProcessStartInfo(Entry){WorkingDirectory=Home,UseShellExecute=false};
        info.EnvironmentVariables.Remove("ELECTRON_RUN_AS_NODE");
        info.EnvironmentVariables.Remove("NODE_OPTIONS");
        Process.Start(info);
    }
    static void Setup(){
        var form=new Form {Text="镜织 · 首次运行",ClientSize=new Size(492,258),FormBorderStyle=FormBorderStyle.FixedDialog,
            StartPosition=FormStartPosition.CenterScreen,MaximizeBox=false,Font=new Font("Microsoft YaHei UI",10),
            BackColor=Color.FromArgb(25,26,29),ForeColor=Color.White,Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath)};
        var title=new Label {Text="准备本机剪辑环境",Left=26,Top=24,Width=445,Height=34,Font=new Font(form.Font.FontFamily,15,FontStyle.Bold)};
        var desc=new Label {Text="首次需从 GitHub 等站点下载约 1 GB 的组件和模型。请预留 3 GB 空间。准备完成后可离线剪辑，视频留在你的电脑上。",Left=26,Top=72,Width=440,Height=70};
        var bar=new ProgressBar {Left=26,Top=150,Width=440,Height=10};
        var primary=new Button {Text="下载并打开",Left=333,Top=191,Width=133,Height=40,FlatStyle=FlatStyle.Flat,BackColor=Color.FromArgb(208,250,102),ForeColor=Color.FromArgb(20,25,15)};
        var other=new Button {Text="取消",Left=223,Top=191,Width=92,Height=40,FlatStyle=FlatStyle.Flat};
        form.Controls.AddRange(new Control[]{title,desc,bar,primary,other});
        CancellationTokenSource active=null;
        other.Click+=(sender,e)=>form.Close();
        form.FormClosing+=(sender,e)=>{if(active!=null){e.Cancel=true;other.Enabled=false;active.Cancel();}};
        primary.Click+=async (sender,e)=>{
            active=new CancellationTokenSource();
            primary.Enabled=false;
            title.Text="正在准备镜织";
            try{
                await Task.Run(()=>Prepare((label,pct)=>form.BeginInvoke(new Action(()=>{
                    desc.Text=label+"　"+pct+"%\n中途取消后，重新运行可继续下载。";bar.Value=pct;
                })),active.Token));
                if(!active.IsCancellationRequested)Run();
                active.Dispose();active=null;form.Close();
            }catch(Exception ex){
                bool stopped=active.IsCancellationRequested;
                active.Dispose();active=null;
                if(stopped){form.Close();return;}
                title.Text="准备中断，已保留下载进度";
                desc.Text="请检查网络和可用空间，也可按 docs/credits.md 手动准备文件。";
                primary.Text="重试";primary.Enabled=true;other.Enabled=true;
                MessageBox.Show(form,ex.GetBaseException().Message,"镜织",MessageBoxButtons.OK,MessageBoxIcon.Warning);
            }
        };
        Application.Run(form);
    }
    [STAThread]
    static int Main(string[] args) {
        Application.EnableVisualStyles();
        bool prepare=args.Length==1 && args[0]=="--prepare";
        try {
            if(!File.Exists(Path.Combine(Home,"main.js")))throw new FileNotFoundException("请完整解压，保留镜织.exe 旁的 FrameWeave 文件夹。");
            if(prepare)Prepare((label,n)=>Console.WriteLine(label+" "+n+"%"),CancellationToken.None);
            else if(Parts.All(p=>p.Ready()))Run();
            else Setup();
            return 0;
        }catch(Exception ex){
            if(prepare)Console.Error.WriteLine(ex.GetBaseException());
            else MessageBox.Show(ex.GetBaseException().Message,"镜织无法启动",MessageBoxButtons.OK,MessageBoxIcon.Warning);
            return 1;
        }
    }
}
