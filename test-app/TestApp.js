class TestApp
{
    constructor()
    {
        this.lfs = new LocalFileSystem();

        this.ready = ko.observable(false);

        this.currentPath = ko.observable("");
        this.entries = ko.observableArray([]);
        this.activeFile = ko.observable(null);
        this.pendingNewFile = ko.observable(false);
        this.content = ko.observable("");

        this.logLines = ko.observableArray([]);

        this.filenameText = ko.pureComputed(() =>
        {
            const name = this.activeFile();

            if(!name) { return "// no file selected"; }
            if(this.pendingNewFile()) { return `${name} *new*`; }

            return name;
        });

        this.pathDisplay = ko.pureComputed(() =>
        {
            const path = this.currentPath();

            return path ? `/${path}` : "/";
        });

        this.atRoot = ko.pureComputed(() => this.currentPath() === "");

        this.filenameEmpty = ko.pureComputed(() => !this.activeFile());
        this.hasActiveFile = ko.pureComputed(() => !!this.activeFile());
        this.isEmptyDir = ko.pureComputed(() => this.ready() && this.entries().length === 0);

        this.log("ready. click [ SELECT FOLDER ] to begin.");
    }

    log(msg, kind)
    {
        this.logLines.unshift({
            time: new Date().toLocaleTimeString(),
            msg: `> ${msg}`,
            kind: kind || "ok"
        });
    }

    isActive(entry)
    {
        return entry.name === this.activeFile() && !this.pendingNewFile();
    }

    joinPath(base, name)
    {
        return base ? `${base}/${name}` : name;
    }

    async pickFolder()
    {
        try
        {
            await this.lfs.setWorkingDirectory();

            this.ready(true);
            this.currentPath("");
            this.activeFile(null);
            this.pendingNewFile(false);
            this.content("");
            this.log(`picked folder "${this.lfs.directoryHandle.name}"`);

            await this.refreshList();
        }
        catch(error)
        {
            this.log(`setWorkingDirectory failed: ${error.message}`, "error");
        }
    }

    async refreshList()
    {
        try
        {
            const entries = await this.lfs.listFiles(this.currentPath());

            entries.sort((a, b) =>
            {
                if(a.kind !== b.kind) { return a.kind === "directory" ? -1 : 1; }

                return a.name.localeCompare(b.name);
            });

            this.entries(entries);
        }
        catch(error)
        {
            this.log(`listFiles failed: ${error.message}`, "error");
        }
    }

    async onRefreshClick()
    {
        if(!this.ready()) { return; }

        this.log("refresh");

        await this.refreshList();
    }

    async onEntryClick(entry)
    {
        if(entry.kind === "directory")
        {
            await this.navigateInto(entry.name);

            return;
        }

        const fullPath = this.joinPath(this.currentPath(), entry.name);

        try
        {
            const text = await this.lfs.readFile(fullPath);

            this.content(text);
            this.activeFile(entry.name);
            this.pendingNewFile(false);

            this.log(`read ${fullPath} (${text.length} bytes)`);
        }
        catch(error)
        {
            this.log(`read failed for ${fullPath}: ${error.message}`, "error");
        }
    }

    async navigateInto(name)
    {
        this.currentPath(this.joinPath(this.currentPath(), name));
        this.activeFile(null);
        this.pendingNewFile(false);
        this.content("");

        this.log(`cd ${this.pathDisplay()}`);

        await this.refreshList();
    }

    async onUpClick()
    {
        if(this.atRoot()) { return; }

        const segments = this.currentPath().split("/").filter(s => s.length > 0);

        segments.pop();

        this.currentPath(segments.join("/"));
        this.activeFile(null);
        this.pendingNewFile(false);
        this.content("");

        this.log(`cd ${this.pathDisplay()}`);

        await this.refreshList();
    }

    async onSaveClick()
    {
        const name = this.activeFile();

        if(!name) { return; }

        const fullPath = this.joinPath(this.currentPath(), name);
        const content = this.content();
        const create = this.pendingNewFile();

        try
        {
            await this.lfs.writeFile(fullPath, content, create, false);

            this.log(`wrote ${fullPath} (${content.length} bytes)`);

            if(create)
            {
                this.pendingNewFile(false);

                await this.refreshList();
            }
        }
        catch(error)
        {
            this.log(`write failed for ${fullPath}: ${error.message}`, "error");
        }
    }

    onNewClick()
    {
        if(!this.ready())
        {
            this.log("select a folder first", "error");

            return;
        }

        const name = prompt("new file name:");

        if(!name) { return; }

        this.activeFile(name);
        this.pendingNewFile(true);
        this.content("");

        this.log(`new file queued: ${this.joinPath(this.currentPath(), name)}`);
    }

    async onNewFolderClick()
    {
        if(!this.ready())
        {
            this.log("select a folder first", "error");

            return;
        }

        const name = prompt("new folder name:");

        if(!name) { return; }

        const fullPath = this.joinPath(this.currentPath(), name);

        try
        {
            await this.lfs.createDirectory(fullPath);

            this.log(`created directory ${fullPath}`);

            await this.refreshList();
        }
        catch(error)
        {
            this.log(`createDirectory failed for ${fullPath}: ${error.message}`, "error");
        }
    }
}

document.addEventListener("DOMContentLoaded", () => { ko.applyBindings(new TestApp()); });
