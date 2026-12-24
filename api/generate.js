// Vercel Serverless Function: /api/generate
// Nhiệm vụ: giấu GEMINI_API_KEY ở phía server, kiểm tra dữ liệu đầu vào,
// giới hạn tần suất cơ bản theo IP và gọi Gemini API trả về JSON cấu trúc.

const RATE_WINDOW_MS = 10 * 60 * 1000; // 10 phút
const RATE_MAX = Math.max(1, Number(process.env.RATE_LIMIT_MAX || 10));
const ipHits = new Map();

function checkRateLimit(ip) {
  const now = Date.now();
  const bucket = ipHits.get(ip) || [];
  const recent = bucket.filter((ts) => now - ts < RATE_WINDOW_MS);
  if (recent.length >= RATE_MAX) {
    ipHits.set(ip, recent);
    return false;
  }
  recent.push(now);
  ipHits.set(ip, recent);
  // Tránh phình bộ nhớ trên warm instance
  if (ipHits.size > 2000) {
    for (const [k, list] of ipHits.entries()) {
      const kept = list.filter((ts) => now - ts < RATE_WINDOW_MS);
      if (kept.length === 0) ipHits.delete(k);
      else ipHits.set(k, kept);
    }
  }
  return true;
}

function getClientIp(req) {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.headers['x-real-ip'] || req.socket?.remoteAddress || 'unknown';
}

function safeParseJson(rawText) {
  if (!rawText) throw new Error('Gemini trả về nội dung rỗng.');
  const cleaned = String(rawText)
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  return JSON.parse(cleaned);
}

function buildOutlinePrompt(sourceText, config, hasImage) {
  const level = config?.level || 'Đại học / Cao đẳng';
  const focus = config?.focus || 'Bám sát 100% sườn tài liệu';
  const mcqCount = Math.min(25, Math.max(3, Number(config?.mcqCount || 8)));
  const essayCount = Math.min(10, Math.max(1, Number(config?.essayCount || 4)));
  const difficulty = config?.difficulty || 'Cân bằng (Nhớ - Hiểu - Vận dụng)';
  const titleHint = config?.titleHint ? `Gợi ý tên học phần/chủ đề: "${config.titleHint}".` : '';

  return `Bạn là chuyên gia thiết kế đề cương kiểm tra học thuật cho ứng dụng OutlineAI (nhà sáng lập: Nguyễn Đình Anh).
Nhiệm vụ: Đọc kỹ tài liệu gốc ${hasImage ? '(gồm cả nội dung trong ảnh đính kèm nếu có)' : ''} và xây dựng ĐỀ CƯƠNG KIỂM TRA BÁM SÁT SƯỜN KIẾN THỨC CỦA TÀI LIỆU, tuyệt đối KHÔNG bịa kiến thức ngoài tài liệu gốc.

Cấu hình:
- Trình độ: ${level}
- Mục tiêu bám sát: ${focus}
- Độ khó câu hỏi: ${difficulty}
- Số câu trắc nghiệm: ${mcqCount}
- Số câu tự luận / trả lời ngắn: ${essayCount}
${titleHint}

Hãy trả về DUY NHẤT một đối tượng JSON hợp lệ (không thêm markdown fence, không thêm lời giải thích ngoài JSON) theo đúng cấu trúc sau:
{
  "title": "Tên đề cương ngắn gọn, rõ ràng",
  "subject": "Tên môn / lĩnh vực",
  "summary": "Tóm tắt 2-3 câu về phạm vi kiến thức bám sát tài liệu gốc",
  "sourceCoverage": 95,
  "estimatedMinutes": 45,
  "extractedSource": "Nếu người dùng gửi ảnh, chép lại sườn nội dung chính đọc được từ ảnh (tối đa 1200 từ). Nếu chỉ có văn bản, để chuỗi rỗng.",
  "sections": [
    {
      "id": "sec-1",
      "heading": "1. Tên chương / mục theo đúng sườn tài liệu",
      "importance": "Cao",
      "sourceRef": "Cụm từ khóa ngắn có xuất hiện nguyên văn trong tài liệu gốc để đối chiếu",
      "keyPoints": [
        "Ý trọng tâm 1 sát tài liệu gốc",
        "Ý trọng tâm 2 sát tài liệu gốc"
      ],
      "formulasOrTerms": [
        "Khái niệm / định nghĩa / công thức cần nhớ chính xác"
      ]
    }
  ],
  "mcqQuestions": [
    {
      "id": "mcq-1",
      "sectionId": "sec-1",
      "question": "Câu hỏi trắc nghiệm?",
      "options": ["Phương án A", "Phương án B", "Phương án C", "Phương án D"],
      "answerIndex": 0,
      "explanation": "Giải thích ngắn gọn dẫn lại ý từ mục tương ứng của tài liệu",
      "level": "Hiểu"
    }
  ],
  "essayQuestions": [
    {
      "id": "essay-1",
      "sectionId": "sec-1",
      "question": "Câu hỏi tự luận / trả lời ngắn bám sát tài liệu?",
      "sampleAnswer": "Gợi ý đáp án chi tiết theo đúng ý tài liệu gốc",
      "rubric": "Thang điểm ngắn gọn (ví dụ: nêu đúng định nghĩa 1đ, phân tích ví dụ 1đ)",
      "level": "Vận dụng"
    }
  ]
}

Yêu cầu chất lượng:
1. "sections" giữ đúng thứ tự các phần trong tài liệu gốc (tối thiểu 2 phần nếu tài liệu đủ dài).
2. "sourceRef" phải trích ngắn 2-6 từ CÓ THẬT trong tài liệu gốc để giao diện làm nổi bật đối chiếu.
3. "mcqQuestions" có đúng ${mcqCount} câu, mỗi câu đúng 4 phương án, answerIndex nằm trong 0..3.
4. "essayQuestions" có đúng ${essayCount} câu.
5. Dùng tiếng Việt tự nhiên, chuẩn xác học thuật (giữ nguyên thuật ngữ/ký hiệu chuyên ngành gốc).

${sourceText ? `--- TÀI LIỆU GỐC ---\n${sourceText}` : '--- CHỈ CÓ ẢNH TÀI LIỆU ĐÍNH KÈM ---'}`;
}

function buildMoreQuestionsPrompt(sourceText, section) {
  return `Bạn là trợ lý ôn tập của ứng dụng OutlineAI.
Dựa CHẶT CHẼ vào mục kiến thức "${section?.heading || ''}" và tài liệu gốc dưới đây, hãy tạo thêm 3 câu hỏi trắc nghiệm mới và 2 câu hỏi tự luận ngắn (không trùng lặp nội dung quá đơn giản).

Trả về DUY NHẤT JSON hợp lệ theo cấu trúc:
{
  "mcqQuestions": [
    {
      "id": "mcq-extra-1",
      "sectionId": "${section?.id || 'sec-1'}",
      "question": "Câu hỏi?",
      "options": ["A", "B", "C", "D"],
      "answerIndex": 0,
      "explanation": "Giải thích ngắn",
      "level": "Vận dụng"
    }
  ],
  "essayQuestions": [
    {
      "id": "essay-extra-1",
      "sectionId": "${section?.id || 'sec-1'}",
      "question": "Câu hỏi tự luận?",
      "sampleAnswer": "Gợi ý trả lời",
      "rubric": "Tiêu chí chấm",
      "level": "Vận dụng"
    }
  ]
}

Ý chính của mục: ${JSON.stringify(section?.keyPoints || [])}
--- TÀI LIỆU GỐC (TRÍCH ĐOẠN) ---
${String(sourceText || '').slice(0, 18000)}`;
}

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Chỉ hỗ trợ phương thức POST.' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(503).json({
      error: 'Server chưa được cấu hình GEMINI_API_KEY trên Vercel Environment Variables. Bạn có thể cấu hình key trên Vercel hoặc tạm chuyển sang chế độ tự nhập key cá nhân / Chế độ Demo trong Cài đặt.'
    });
  }

  const ip = getClientIp(req);
  if (!checkRateLimit(ip)) {
    return res.status(429).json({
      error: `Bạn đã vượt quá giới hạn ${RATE_MAX} lượt tạo đề cương trong 10 phút. Vui lòng thử lại sau ít phút.`
    });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const action = body.action === 'moreQuestions' ? 'moreQuestions' : 'generate';
    const sourceText = String(body.sourceText || '').trim().slice(0, 80000);
    const imageBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';
    const imageMimeType = typeof body.imageMimeType === 'string' ? body.imageMimeType.trim() : 'image/jpeg';

    if (action === 'generate' && !sourceText && !imageBase64) {
      return res.status(400).json({ error: 'Vui lòng cung cấp văn bản tài liệu hoặc ảnh chụp tài liệu.' });
    }
    if (imageBase64 && imageBase64.length > 8_500_000) {
      return res.status(413).json({ error: 'Ảnh quá lớn (tối đa ~6 MB). Vui lòng nén hoặc cắt gọn ảnh.' });
    }

    const allowedMimes = ['image/jpeg', 'image/png', 'image/webp'];
    const safeMime = allowedMimes.includes(imageMimeType) ? imageMimeType : 'image/jpeg';

    const promptText = action === 'moreQuestions'
      ? buildMoreQuestionsPrompt(sourceText, body.section)
      : buildOutlinePrompt(sourceText, body.config, Boolean(imageBase64));

    const parts = [{ text: promptText }];
    if (action === 'generate' && imageBase64) {
      parts.push({
        inlineData: {
          mimeType: safeMime,
          data: imageBase64
        }
      });
    }

    const model = process.env.GEMINI_MODEL || 'gemini-3-flash-preview';
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

    const geminiResp = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey
      },
      body: JSON.stringify({
        contents: [{ role: 'user', parts }],
        generationConfig: {
          temperature: 0.25,
          responseMimeType: 'application/json'
        }
      })
    });

    if (!geminiResp.ok) {
      const errText = await geminiResp.text().catch(() => '');
      console.error('Gemini API error:', geminiResp.status, errText.slice(0, 400));
      return res.status(502).json({
        error: `Lỗi từ Gemini API (mã ${geminiResp.status}). Hãy kiểm tra GEMINI_API_KEY và biến GEMINI_MODEL (${model}) trên Vercel.`
      });
    }

    const data = await geminiResp.json();
    const rawOutput = data?.candidates?.[0]?.content?.parts
      ?.map((p) => p.text || '')
      .join('') || '';

    const parsed = safeParseJson(rawOutput);
    return res.status(200).json({ ok: true, model, result: parsed });
  } catch (err) {
    console.error('OutlineAI /api/generate failed:', err);
    return res.status(500).json({
      error: 'Không thể tạo đề cương lúc này. Vui lòng thử lại với tài liệu ngắn hơn hoặc kiểm tra log trên Vercel.'
    });
  }
}
