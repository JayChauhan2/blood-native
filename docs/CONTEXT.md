# Words

The words this project uses for its own things, so that a name means one thing everywhere: in code, docs and issues.

**App**: a Blood package with `State`, `Msg`, `on` and `draw`.

**State**: everything the app remembers. One struct, owned by the runtime. _Avoid_: store, model.

**Message**: one thing that happened, a value of the app's `Msg`. _Avoid_: action. An event is what the phone reports, and it may or may not become a message.

**Draw**: running the app's `draw` to get a new tree. It is not painting. _Avoid_: render.

**View**: in Blood, one entry `draw` makes, such as a text or a row. **Native view**: what iOS or Android shows for it. One view can need several native views. **Foreign view**: a native view of another library, which the app asks for by name with `v.native`.

**Key**: the name a view has among its neighbours. **Path**: the keys from the top down to a view, joined with `/`. The library's own wrapper views are not in it.

**Tree**: all views of one draw. The runtime keeps the last one and compares.

**Step**: one call into Blood, with events in and operations out.

**Operation**: one instruction for the host, such as "create this view" or "start this timer". _Avoid_: command, which is something else here.

**Command**: something `on` asks for once, through `cmds`: a haptic, a link, focus.

**Task**: work that is declared in `draw` and lives as long as it is drawn: a timer, a request, a module call.

**Commit**: one handover of a changed tree to Fabric.

**Host**: the TypeScript that decodes operations and calls Fabric. The browser preview has its own small one for the DOM. _Avoid_: bridge, renderer.

**Engine**: the compiled Blood code the host calls: JavaScript, native or WebAssembly.

**Module**: something a call goes to by name: one of the built-in services (`http`, `storage`), an Expo module, or one the app adds.

**Phone**: the device, a simulator and an emulator alike, unless the difference matters.
