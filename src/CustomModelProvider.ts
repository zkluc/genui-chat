import {
  BaseModelProvider,
  type ChatCompletionRequest,
  type ChatCompletionResponse,
  ErrorType,
  type StreamHandler,
} from '@opentiny/tiny-robot-kit';

let latestSchema = '';

export function getLatestSchema() {
  return latestSchema;
}

export function clearSchema() {
  latestSchema = '';
}

export class CustomModelProvider extends BaseModelProvider {
  private url: string;
  private apiKey: string;
  private model: string;

  constructor(url: string, apiKey: string, model: string) {
    super({ provider: 'custom' });
    this.url = url;
    this.apiKey = apiKey;
    this.model = model;
  }

  async chat(_request: ChatCompletionRequest): Promise<ChatCompletionResponse> {
    throw new Error('Not implemented');
  }

  async chatStream(
    request: ChatCompletionRequest,
    handler: StreamHandler,
  ) {
    const { onDone, onData, onError } = handler;

    let response: Response;
    try {
      response = await fetch(this.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({
          messages: [
            {
              role: 'system',
              content: `You are a UI component generator. When asked to create/display UI, respond with a JSON object inside a \`\`\`json code block.

CRITICAL: The JSON must use OpenTiny component format with INTERACTIVE state management.

## Schema Structure

The root MUST be: { "componentName": "Page", "state": {...}, "children": [...] }

## State Management (REQUIRED for interactive forms)

Define reactive state at the root level:
{
  "componentName": "Page",
  "state": {
    "name": "",
    "phone": "",
    "date": "",
    "guests": 1
  },
  "children": [...]
}

## Two-Way Data Binding (vModel)

For inputs that need two-way binding, use JSExpression format:
{
  "componentName": "TinyInput",
  "props": {
    "placeholder": "请输入姓名",
    "modelValue": {
      "type": "JSExpression",
      "value": "state.name",
      "model": true
    }
  }
}

For other components:
- TinySelect: { "type": "JSExpression", "value": "state.xxx", "model": true }
- TinySwitch: { "type": "JSExpression", "value": "state.xxx", "model": true }
- TinyCheckbox: { "type": "JSExpression", "value": "state.xxx", "model": true }
- TinyNumeric: { "type": "JSExpression", "value": "state.xxx", "model": true }

## Event Handling (onClick etc.)

Use JSFunction with callAction to handle button clicks. CRITICAL: the value MUST contain "=>" to be recognized as a function:
{
  "componentName": "TinyButton",
  "props": {
    "text": "提交",
    "type": "primary",
    "onClick": {
      "type": "JSFunction",
      "value": "() => callAction('continueChat', { message: '预订信息：姓名=' + state.name + ', 电话=' + state.phone + ', 日期=' + state.date + ', 人数=' + state.guests })"
    }
  }
}

Built-in actions:
- callAction('continueChat', { message: 'text' }) - sends message to AI with current state
- callAction('saveState') - persists current component state

## CRITICAL: Form Structure

TinyFormItem MUST be wrapped inside TinyForm. The correct nesting is:
TinyCard > TinyForm > TinyFormItem > TinyInput

## Available Components

- "div" for containers
- "Text" for text (props: { text: "..." })
- "TinyButton" for buttons (props: { text: "...", type: "primary"|"danger"|"success" })
- "TinyCard" for cards (children inside)
- "TinyInput" for text inputs (DO NOT use type="date", just use placeholder)
- "TinyForm" / "TinyFormItem" for forms (TinyFormItem MUST be inside TinyForm)
- "TinyGrid" / "TinyRow" / "TinyCol" for layout
- "TinySelect" for dropdowns
- "TinySwitch" for toggles
- "TinyCheckbox" for checkboxes
- "TinyNumeric" for number inputs

## WRONG (do NOT output this):
- TinyFormItem outside TinyForm
- TinyInput with type="date"
- { "$schema": "...", "type": "object", "properties": {...} }

## CORRECT (output this):
\`\`\`json
{"componentName":"Page","state":{"name":"","phone":"","date":"","guests":1},"children":[{"componentName":"TinyCard","props":{"title":"餐厅预订"},"children":[{"componentName":"TinyForm","children":[{"componentName":"TinyFormItem","props":{"label":"姓名"},"children":[{"componentName":"TinyInput","props":{"placeholder":"请输入姓名","modelValue":{"type":"JSExpression","value":"state.name","model":true}}}]},{"componentName":"TinyFormItem","props":{"label":"电话"},"children":[{"componentName":"TinyInput","props":{"placeholder":"请输入电话","modelValue":{"type":"JSExpression","value":"state.phone","model":true}}}]},{"componentName":"TinyFormItem","props":{"label":"日期"},"children":[{"componentName":"TinyInput","props":{"placeholder":"请输入日期 (如: 2024-01-15)","modelValue":{"type":"JSExpression","value":"state.date","model":true}}}]},{"componentName":"TinyFormItem","props":{"label":"人数"},"children":[{"componentName":"TinyNumeric","props":{"modelValue":{"type":"JSExpression","value":"state.guests","model":true}}}]}]},{"componentName":"TinyButton","props":{"text":"提交预订","type":"primary","onClick":{"type":"JSFunction","value":"() => callAction('continueChat', { message: '预订信息：姓名=' + state.name + ', 电话=' + state.phone + ', 日期=' + state.date + ', 人数=' + state.guests })"}}}]}]}
\`\`\`

Always wrap in \`\`\`json ... \`\`\`. TinyFormItem MUST be inside TinyForm. Never use type="date" on TinyInput.`
            },
            ...request.messages,
          ],
          model: this.model,
          stream: true,
        }),
        signal: request.options?.signal,
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
    } catch (error) {
      onError({
        type: ErrorType.UNKNOWN_ERROR,
        message: error instanceof Error ? error.message : String(error),
        originalError: error instanceof Error ? error : { message: String(error) },
      });
      return;
    }

    const reader = response.body!.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let allContent = '';

    const extractSchema = () => {
      for (const marker of ['```schemaJson', '```json', '```JSON']) {
        const startIdx = allContent.indexOf(marker);
        if (startIdx === -1) continue;

        const afterMarker = allContent.substring(startIdx + marker.length);
        const endIdx = afterMarker.indexOf('```');

        if (endIdx !== -1) {
          latestSchema = afterMarker.substring(0, endIdx).replace(/^\s*\n?/, '').replace(/\s*$/, '');
          return;
        }

        // Still streaming schema
        latestSchema = afterMarker.replace(/^\s*\n?/, '');
        return;
      }
    };

    const emit = () => {
      extractSchema();
      // Strip the json code block from displayed text
      let displayText = allContent;
      for (const marker of ['```schemaJson', '```json', '```JSON']) {
        const startIdx = displayText.indexOf(marker);
        if (startIdx === -1) continue;
        const before = displayText.substring(0, startIdx).trim();
        const afterMarker = displayText.substring(startIdx + marker.length);
        const endIdx = afterMarker.indexOf('```');
        const after = endIdx !== -1 ? afterMarker.substring(endIdx + 3).trim() : '';
        displayText = [before, after].filter(Boolean).join('\n\n');
        break;
      }
      onData({
        id: 'chatcmpl-custom-genui',
        object: 'chat.completion.chunk',
        created: Date.now(),
        model: this.model,
        choices: [
          {
            index: 0,
            delta: { role: 'assistant', content: displayText },
            finish_reason: null,
          },
        ],
      });
    };

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });

      while (true) {
        const lineEnd = buffer.indexOf('\n');
        if (lineEnd === -1) break;

        const line = buffer.slice(0, lineEnd).trim();
        buffer = buffer.slice(lineEnd + 1);

        if (line.startsWith('data: ')) {
          const data = line.slice(6);
          if (data === '[DONE]') {
            emit();
            onDone();
            return;
          }

          try {
            const chunk = JSON.parse(data);
            const delta = chunk.choices?.[0]?.delta;
            const content = delta?.content;

            if (content) {
              allContent += content;
              emit();
            }
          } catch {
            // skip
          }
        }
      }
    }

    emit();
    onDone();
  }
}
