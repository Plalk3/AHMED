import { GoogleGenAI } from "@google/genai";
import { Transaction } from "../types";

export const analyzeDataWithGemini = async (transactions: Transaction[]): Promise<string> => {
  try {
    const apiKey = process.env.API_KEY;
    if (!apiKey) {
      return "عذراً، لم يتم ضبط مفتاح API الخاص بـ Gemini.";
    }

    const ai = new GoogleGenAI({ apiKey });
    
    // Prepare a summary of the data to send to the model
    // We limit to last 20 transactions to avoid token limits in this demo
    const recentTransactions = transactions.slice(0, 20).map(t => ({
      driver: t.driverName,
      route: t.route,
      custody: t.custodyAmount,
      fuel: t.expenses.fuel,
      maintenance: t.expenses.maintenance,
      net: t.netBalance
    }));

    const prompt = `
      بصفتك مدير حسابات خبير لشركة نقل، قم بتحليل البيانات المالية التالية للسائقين.
      ابحث عن أنماط غير طبيعية، مثل استهلاك وقود مرتفع بشكل غير مبرر لسائق معين، أو مصاريف صيانة متكررة.
      قدم ملخصاً موجزاً وباللغة العربية مع نصائح للتوفير.
      
      البيانات (JSON):
      ${JSON.stringify(recentTransactions)}
    `;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
    });

    return response.text || "لم يتم استلام رد من الذكاء الاصطناعي.";

  } catch (error) {
    console.error("Gemini Error:", error);
    return "حدث خطأ أثناء الاتصال بخدمة الذكاء الاصطناعي.";
  }
};