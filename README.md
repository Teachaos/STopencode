# STopencode

为 SillyTavern 增加 **OpenCode** 聊天补全来源，并自动处理 OpenCode Go 要求的 `x-opencode-session` 请求头。

扩展复用酒馆原生 Custom OpenAI 兼容通道，因此不需要服务端插件，也不需要另外维护 Responses 转换。OpenCode 官方会将 Chat Completions 请求翻译给原生使用 Responses 的文本模型。

## 功能

- OpenCode Go、OpenCode Console 按量付费，以及旧版 Go/Zen 地址预设。
- 原生 API Key 管理、模型列表、手动模型 ID、流式输出、图片输入和工具调用。
- 同一聊天跨回合、重新生成和重试复用一个 session ID；不同聊天使用不同 ID。
- session ID 保存在当前聊天的 `chatMetadata.stopencode_session_id` 中。
- 扩展面板可查看、复制和重新生成当前聊天的 session ID。
- 保留“附加参数”中的自定义请求体和请求头；自动 session 开启时会替换同名旧 session 头。
- 仅向受支持的 `https://opencode.ai` 官方地址自动发送 session ID，不向其他主机泄露。
- 自动设置 `User-Agent: SillyTavern-OpenCode/0.1.0`，可在附加请求头中覆盖。

## 安装

需要 SillyTavern **1.14.0 或更新版本**。当前实现按 SillyTavern 1.19.1 的扩展接口核对。

1. 打开“扩展”面板，选择“安装扩展”。
2. 输入仓库地址：

   ```text
   https://github.com/Teachaos/STopencode
   ```

3. 安装完成后刷新浏览器页面。

不需要修改 `config.yaml`，也不需要运行 `node plugins.js install`。

## 使用 OpenCode Go

1. 打开“API 连接”，API 类型选择“聊天补全（Chat Completion）”。
2. “聊天补全来源”选择 **OpenCode**。
3. 扩展会自动把 Custom Endpoint 设置为：

   ```text
   https://opencode.ai/inference/go/openai/v1
   ```

4. 在下方的 Custom API Key 输入框填写 OpenCode API Key，然后点击“连接”。
5. 选择模型，或直接输入模型 ID，开始聊天。

旧地址 `https://opencode.ai/zen/go/v1` 仍受支持，可在扩展设置中切换。

## 使用 Console 按量付费

在“扩展设置 → OpenCode → API 地址预设”中选择 **OpenCode Console（按量付费）**，地址会变为：

```text
https://opencode.ai/inference/openai/v1
```

然后使用对应的 Console API Key 连接。Go 与 Console 的额度和密钥权限不同，请确保密钥属于所选服务。

## Session 行为

- 第一次向官方地址生成时创建 `ses_...` ID。
- 同一聊天持续复用，并保存到聊天元数据，刷新页面不会更换。
- 新建聊天后使用新的 ID。
- “重新生成”按钮会主动轮换当前聊天的 ID。
- 无聊天上下文的小测试请求使用页面级临时 ID。
- 关闭自动 session 后，扩展保留“附加参数”里手工填写的 session 头。

“附加参数”仍可使用 YAML 或 JSON。例如：

```yaml
X-Custom-Header: custom-value
User-Agent: My-SillyTavern/1.0
```

自动 session 开启时，无需手写 `x-opencode-session`；旧值会被当前聊天的 ID 替换。

## 自定义反代

“保留当前 Custom 地址”可避免扩展修改现有地址。出于安全考虑，非 `opencode.ai` 主机不会收到自动生成的 session ID。若可信反代必须转发该头，可以关闭自动 session，并在“附加参数”中手工配置固定值；这种配置不具备按聊天隔离能力。

## 开发验证

要求 Node.js 18 或更新版本：

```bash
npm install
npm test
npm run check
```

测试覆盖官方地址识别、完整端点规范化、session 创建与复用、请求头合并和跨主机泄露防护。未使用真实 API Key 进行在线生成测试。

## 参考

- [SillyTavern](https://github.com/SillyTavern/SillyTavern)
- [OpenCode Go](https://opencode.ai/docs/console/go/)
- [OpenCode Inference API](https://opencode.ai/docs/console/api/inference/)
- [SillyTavern-OpenAI-Responses](https://github.com/AES0529/SillyTavern-OpenAI-Responses)
- [dsh-Go #1709：MissingSessionID](https://github.com/ccch1mneyyy/dsh-Go/issues/1709)
- [dsh-Go #2628：OpenCode Go 支持建议](https://github.com/ccch1mneyyy/dsh-Go/issues/2628)

## License

Apache-2.0
