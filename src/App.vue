<script setup lang="ts">
import { GenuiConfigProvider, GenuiRenderer } from '@opentiny/genui-sdk-vue';
import { TrBubbleList, TrBubbleProvider, TrSender } from '@opentiny/tiny-robot';
import { AIClient } from '@opentiny/tiny-robot-kit';
import '@opentiny/tiny-robot/dist/style.css';
import { h, ref, } from 'vue';
import { clearSchema, CustomModelProvider, getLatestSchema } from './CustomModelProvider';

// const API_URL = 'https://apihub.agnes-ai.com/v1/chat/completions';
// const API_KEY = 'sk-xztKzIy0yCTjHEBWS4n0PebLqAFbE5CKQabKPPL7lrxve30K';
// const MODEL = 'agnes-2.0-flash';
const API_URL = 'https://api.moonshot.cn/v1/chat/completions';
const API_KEY = 'sk-zgO7Inru44Qs6aGRnJLHAAh8iTxZlRfUEU78Ki6WZB93Sd3E';
const MODEL = 'kimi-k2.5';

const client = new AIClient({
  provider: 'custom',
  providerImplementation: new CustomModelProvider(API_URL, API_KEY, MODEL),
});

type Role = 'user' | 'assistant' | 'system' | string;

type TextContent = { type: 'text'; text: string };
type GenuiSchemaContent = { type: 'genui-schema'; schema: string | Record<string, any>; generating?: boolean };
type ContentItem = TextContent | GenuiSchemaContent | string;

type Message = { role: Role; content: string | ContentItem[] };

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
        messages: messages.value,
        options: { stream: true, signal: abortController.signal },
      },
      {
        onData: (data: any) => {
          const lastMsg = messages.value[messages.value.length - 1];
          if (lastMsg?.role === 'assistant') {
            // Build content array with text + schema
            const text = typeof data.content === 'string' ? data.content : '';
            const schema = getLatestSchema();
            const items: any[] = [];
            if (text) items.push({ type: 'text', text });
            if (schema) items.push({ type: 'genui-schema', schema, generating: isProcessing.value });
            lastMsg.content = items.length > 0 ? items : text;
            lastMsg.role = 'assistant';
          } else {
            const text = typeof data.content === 'string' ? data.content : '';
            const schema = getLatestSchema();
            const items: any[] = [];
            if (text) items.push({ type: 'text', text });
            if (schema) items.push({ type: 'genui-schema', schema, generating: isProcessing.value });
            messages.value.push({
              role: 'assistant',
              content: items.length > 0 ? items : text,
            });
          }
        },
        onError: (error: any) => console.error('Stream error:', error),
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

const contentRendererMatches = [
  {
    find: (_msg: any, content: any) => {
      return content?.type === 'genui-schema';
    },
    renderer: (props: any) => {
      const contentItem = props.message?.content?.[props.contentIndex];
      const schemaStr = contentItem?.schema || '';
      let schemaObj;
      try { schemaObj = JSON.parse(schemaStr); } catch { schemaObj = schemaStr; }
      if (schemaObj && typeof schemaObj === 'object' && !schemaObj.state) {
        schemaObj.state = {};
      }
      try {
        return h('div', { style: 'padding:8px 0' },
          h(GenuiRenderer, {
            content: schemaObj,
            generating: false,
            isJsonComplete: true,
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
