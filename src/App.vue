<script setup lang="ts">
import { GenuiConfigProvider, GenuiRenderer } from '@opentiny/genui-sdk-vue';
import {
  TrBubbleList,
  TrBubbleProvider,
  TrSender,
  type BubbleContentRendererMatch,
  type BubbleContentRendererProps,
} from '@opentiny/tiny-robot';
import { AIClient, type AIAdapterError, type ChatCompletionStreamResponse, type ChatMessage } from '@opentiny/tiny-robot-kit';
import '@opentiny/tiny-robot/dist/style.css';
import { h, ref, } from 'vue';
import { clearSchema, CustomModelProvider, getLatestSchema } from './CustomModelProvider';

const API_URL = import.meta.env.VITE_API_URL;
const API_KEY = import.meta.env.VITE_API_KEY;
const MODEL = import.meta.env.VITE_MODEL;

const client = new AIClient({
  provider: 'custom',
  providerImplementation: new CustomModelProvider(API_URL, API_KEY, MODEL),
});

type Role = 'user' | 'assistant' | 'system' | string;

type TextContent = { type: 'text'; text: string };
type GenuiSchemaContent = { type: 'genui-schema'; schema: string | Record<string, unknown>; generating?: boolean };
type ContentItem = TextContent | GenuiSchemaContent;

type Message = { role: Role; content: string | ContentItem[] };

const toApiMessage = (m: Message): ChatMessage => ({
  role: m.role,
  content:
    typeof m.content === 'string'
      ? m.content
      : (() => {
          const text = m.content
            .filter((i): i is TextContent => typeof i !== 'string' && i.type === 'text')
            .map((i) => i.text)
            .join('\n');
          if (text) return text;
          const schema = m.content
            .filter((i): i is GenuiSchemaContent => typeof i !== 'string' && i.type === 'genui-schema')
            .map((i) => '```json\n' + i.schema + '\n```')
            .join('\n');
          return schema || '(UI component generated)';
        })(),
});

const messages = ref<Message[]>([]);
const inputMessage = ref('');
const isProcessing = ref(false);
let abortController: AbortController | null = null;

const sendMessage = async (messageContent: string) => {
  if (isProcessing.value || !messageContent.trim()) return;

  messages.value.push({ role: 'user', content: messageContent });
  clearSchema();

  isProcessing.value = true;
  abortController = new AbortController();

  try {
    await client.chatStream(
      {
        messages: messages.value.map(toApiMessage),
        options: { stream: true, signal: abortController.signal },
      },
      {
        onData: (data: ChatCompletionStreamResponse) => {
          const lastMsg = messages.value[messages.value.length - 1];
          const text = data.choices?.[0]?.delta?.content ?? '';
          const schema = getLatestSchema();
          const items: ContentItem[] = [];
          if (text) items.push({ type: 'text', text });
          if (schema) items.push({ type: 'genui-schema', schema, generating: isProcessing.value });
          const content = items.length > 0 ? items : text;
          if (lastMsg?.role === 'assistant') {
            lastMsg.content = content;
          } else {
            messages.value.push({ role: 'assistant', content });
          }
        },
        onError: (error: AIAdapterError) => console.error('Stream error:', error),
        onDone: () => { isProcessing.value = false; },
      },
    );
  } catch (error) {
    console.error('Request failed:', error);
    isProcessing.value = false;
  } finally {
    abortController = null;
  }
};

const abortRequest = () => {
  abortController?.abort();
  isProcessing.value = false;
};

const contentRendererMatches: BubbleContentRendererMatch[] = [
  {
    find: (_message, content) => {
      return content?.type === 'genui-schema';
    },
    renderer: (props: BubbleContentRendererProps) => {
      const contentItem = props.message.content?.[props.contentIndex];
      if (!contentItem || typeof contentItem === 'string') return null;
      const schemaStr = String(contentItem.schema ?? '');
      let schemaObj: string | Record<string, unknown> = schemaStr;
      try { schemaObj = JSON.parse(schemaStr); } catch { schemaObj = schemaStr; }
      if (schemaObj && typeof schemaObj === 'object' && !('state' in schemaObj)) {
        schemaObj.state = {};
      }
      const customActions: Record<string, { execute: (params: any, context: any) => void }> = {
        continueChat: {
          execute: (params: { message: string }) => {
            sendMessage(params.message);
          },
        },
      };
      try {
        return h('div', { style: 'padding:8px 0' },
          h(GenuiRenderer, {
            content: schemaObj,
            generating: false,
            isJsonComplete: true,
            customActions,
          })
        );
      } catch (e) {
        console.error('GenuiRenderer error:', e);
        return h('pre', { style: 'background:#fee;color:#c00;padding:8px;border-radius:4px;font-size:12px;white-space:pre-wrap' }, schemaStr);
      }
    },
    priority: 10,
  },
];
</script>

<template>
  <GenuiConfigProvider theme="dark">
    <div class="app-container">
      <div class="chat-area">
        <TrBubbleProvider :content-renderer-matches="contentRendererMatches">
          <TrBubbleList :messages="messages" />
        </TrBubbleProvider>
      </div>
      <div class="sender-area">
        <TrSender
          v-model="inputMessage"
          :loading="isProcessing"
          :placeholder="isProcessing ? '思考中...' : '请输入消息'"
          @submit="sendMessage"
          @cancel="abortRequest"
        />
      </div>
    </div>
  </GenuiConfigProvider>
</template>

<style>
body, html { padding: 0; margin: 0; height: 100%; }
#app { height: 100vh; }
</style>

<style scoped>
.app-container {
  display: flex;
  flex-direction: column;
  height: 100vh;
  background: #f5f5f5;
}
.chat-area {
  flex: 1;
  overflow: auto;
  padding: 16px;
}
.sender-area {
  flex-shrink: 0;
  padding: 16px;
  background: #fff;
  border-top: 1px solid #e5e5e5;
}
</style>
