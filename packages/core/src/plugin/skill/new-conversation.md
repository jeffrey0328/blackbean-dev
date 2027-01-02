# Create an independent BlackBean conversation

Use this when the user asks for a new conversation, including “创建新对话” or “另开一个对话处理这件事”. An independent conversation has its own history and appears separately in the session list. Keep the original conversation in place.

1. Use `tools.opencode.session.create` through `execute`, or `opencode_session_create` when exposed directly. Use the tool once per requested conversation. If the user is discussing the feature rather than asking you to open a chat, answer the question instead.
2. Give it a short `title`. The current directory is the default. Set `directory` for a specified project, or `unassigned: true` for “无项目”. For a project named without its path, read the paths with `tools.opencode.sidebar.list`. It runs on the same BlackBean server as this conversation.
   - When the user names a model or a thinking level, set `model` to `"providerID/modelID#variant"`, with the exact ID and variant from `tools.opencode.models`. A thinking level alone keeps this conversation's model. Without `model`, the new conversation uses this conversation's model and thinking level.
3. For an empty conversation omit `prompt`. When asked to start work there, include a self-contained `prompt`: goal, constraints, relevant paths, and how to check the result. Share only the needed context. Keep credentials out of the message. A new conversation has no implicit copy of this history.
4. Report the returned title and session ID. `prompted` means the task was submitted, not completed. If submission failed after creation, report the existing ID and use that conversation for recovery. If creation is unavailable, explain how to use New conversation in the app. A subagent, fork, rename or move is a different operation.
