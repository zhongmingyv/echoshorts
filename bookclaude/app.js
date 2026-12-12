const form = document.getElementById('inquiry-form');
const fields = document.getElementById('inquiry-fields');
const type = document.getElementById('contact-type');
const contact = document.getElementById('contact-value');
const label = document.getElementById('contact-label');
const status = document.getElementById('form-status');
const submit = document.getElementById('submit-inquiry');
const endpoint = 'https://license.echoshorts.win/bookclaude/inquiry';
let lastPayload = '';
let requestId = '';
let submitting = false;

function updateContactType() {
  const options = {
    wechat: { label: '微信号', placeholder: '填写可添加的微信号', type: 'text', inputmode: 'text', autocomplete: 'off', pattern: '\\S{2,64}' },
    qq: { label: 'QQ 号', placeholder: '填写你的 QQ 号', type: 'text', inputmode: 'numeric', autocomplete: 'off', pattern: '[1-9][0-9]{4,14}' },
    email: { label: '邮箱', placeholder: 'you@example.com', type: 'email', inputmode: 'email', autocomplete: 'email' },
  };
  const option = options[type.value];
  label.textContent = option.label;
  contact.type = option.type;
  contact.placeholder = option.placeholder;
  contact.inputMode = option.inputmode;
  contact.autocomplete = option.autocomplete;
  contact.maxLength = type.value === 'email' ? 254 : 64;
  if (option.pattern) contact.pattern = option.pattern;
  else contact.removeAttribute('pattern');
  contact.setCustomValidity('');
}

type.addEventListener('change', () => { contact.value = ''; updateContactType(); contact.focus(); });
contact.addEventListener('input', () => contact.setCustomValidity(''));
contact.addEventListener('invalid', () => {
  contact.setCustomValidity(type.value === 'qq' ? '请填写 5–15 位数字的 QQ 号。' : type.value === 'email' ? '请填写有效的邮箱地址。' : '请填写有效的微信号，不要包含空格。');
});
document.querySelectorAll('[data-interest]').forEach(link => link.addEventListener('click', () => {
  if (!submitting) document.getElementById('interest').value = link.dataset.interest;
}));

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (submitting) return;
  contact.value = contact.value.trim();
  if (!form.reportValidity()) return;
  const payload = {
    contactType: type.value,
    contact: contact.value,
    interest: document.getElementById('interest').value,
    message: document.getElementById('inquiry-message').value.trim(),
    website: document.getElementById('website').value,
  };
  const fingerprint = JSON.stringify(payload);
  // Reuse the ID after timeouts so retries cannot send duplicate emails.
  if (fingerprint !== lastPayload) { requestId = crypto.randomUUID(); lastPayload = fingerprint; }
  submitting = true;
  fields.disabled = true;
  submit.disabled = true;
  submit.textContent = '正在提交…';
  status.className = 'form-status';
  status.textContent = '正在发送你的咨询，请稍候。';
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);
  try {
    const response = await fetch(endpoint, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, requestId }), signal: controller.signal, credentials: 'omit',
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || result.success !== true) {
      const errors = {
        invalid_contact: '联系方式格式不正确，请检查后重新提交。',
        invalid_request: '请检查填写的内容后重新提交。',
        rate_limited: '提交较频繁，请稍后再试，或直接发送邮件联系我们。',
        email_unavailable: '暂时无法发送咨询，请稍后再试，或直接发送邮件联系我们。',
      };
      throw new Error(errors[result.error] || '咨询暂未提交成功，请稍后重试，或直接发送邮件联系我们。');
    }
    window.esTrack && window.esTrack('inquiry_submit', payload.interest);
    status.className = 'form-status success';
    status.textContent = '提交成功！我们会通过你留下的联系方式与你沟通，请留意消息。';
    form.reset(); updateContactType(); lastPayload = ''; requestId = '';
  } catch (error) {
    status.className = 'form-status error';
    status.textContent = error.name === 'AbortError' || error instanceof TypeError
      ? '暂时无法确认提交结果。你填写的内容已保留，请重试，或直接发送邮件联系我们。'
      : error.message;
  } finally {
    clearTimeout(timeout); submitting = false; fields.disabled = false; submit.disabled = false; submit.textContent = '提交咨询';
  }
});

updateContactType();
submit.disabled = false;
document.getElementById('year').textContent = String(new Date().getFullYear());
