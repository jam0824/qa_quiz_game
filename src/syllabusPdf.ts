// 出典のシラバスのPDF：JSTQB のサイト（https://www.jstqb.jp/syllabus/）に置かれている日本語版
// 出典の頭のシラバス名（syllabus-los.ts の name と、FL）から、そのPDFの場所を引く。PDFの場所が変わったらここを直す
const BASE = 'https://www.jstqb.jp/wordpress/wp-content/uploads/';

const PDFS: Record<string, string> = {
  'Foundation Level（CTFL）v4.0': '2026/02/CORE-FOUNDATION-FL%E3%82%B7%E3%83%A9%E3%83%90%E3%82%B9CTFL.pdf',
  'Advanced Level テストマネジメント（CTAL-TM）v3.0': '2026/06/JSTQB-Syllabus.Advanced_TM_VersionV3.0.J04.pdf',
  'Expert Level テストマネジメント（CTEL-TM）2011': '2026/03/JSTQB-Syllabus.Expert_TM_Version2011.J01.pdf',
  'Advanced Level テストアナリスト（CTAL-TA）v4.0': '2026/06/JSTQB-Syllabus.Advanced_TA_VersionV4.0.J01.pdf',
  'モデルベースドテスト担当者（CT-MBT）v1.1': '2026/03/JSTQB-Syllabus.Advanced_MBT_Version1.1.J01.pdf',
  'Advanced Level テクニカルテストアナリスト（CTAL-TTA）v4.0': '2026/06/ISTQB_CTAL-TTA_Syllabus_version2024.v4.0.J02.pdf',
  'Foundation Level Specialist 性能テスト担当者（CT-PT）2018': '2026/03/JSTQB-SyllabusFoundation-PTSpecialist_Version2018.J01.pdf',
  'Advanced Level テスト自動化エンジニア（CTAL-TAE）v2.0': '2026/10/JSTQB-Syllabus.Advanced_TAE_VersionV2.0.J01.pdf',
  'テスト自動化戦略スペシャリスト（CT-TAS）v1.0': '2026/10/JSTQB-Syllabus.Foundation_CT-TAS_V1.0.J01.pdf',
  'アジャイルテスト担当者（CTFL-AT）2014': '2026/03/JSTQB-SyllabusFoundation-AgileExt_Version2014.J02.pdf',
  'Advanced Level アジャイルテクニカルテスト担当者（CTAL-ATT）v1.1': '2026/03/JSTQB-Syllabus.Advanced_ATT_Version1.1.J01.pdf',
  '大規模アジャイルテストのリーダーシップ（CT-ATLaS）v2.0': '2026/07/JSTQB-Syllabus.Foundation_CT-ATLaS_Version2.0.J01.pdf',
  'AIテスティング（CT-AI）v1.0': '2026/03/JSTQB-Syllabus.Foundation_CT-AI_v1.0.J01.pdf',
  '生成AIを使用したテスト（CT-GenAI）v1.0': '2026/10/JSTQB-Syllabus.Foundation_CT-GenAI_Version1.0.J01.pdf',
  'モバイルアプリケーションテスト担当者（CT-MAT）2019': '2026/03/JSTQB-SyllabusFoundation-MobileSpecialist_Version2019.J01.pdf',
  '自動車ソフトウェアテスト担当者（CT-AuT）v2.1.1': '2026/07/JSTQB-Syllabus.Foundation_CT_AuT_Version2.1.1.J01.pdf',
  'ゲームテスト（CT-GaMe）v1.0.1': '2026/03/JSTQB-Syllabus.Foundation_CT_GaMe_v1.0.1.J01.pdf',
};

/** 問題の出典（「シラバス名 節 見出し（p.ページ）」）から、そのシラバスのPDFの場所。知らないシラバスなら undefined */
export function syllabusPdf(source: string): string | undefined {
  const name = Object.keys(PDFS).find(n => source.startsWith(`${n} `));
  return name && BASE + PDFS[name];
}

/** 出典のリンク先：問題が出典のページ（ISTQB 用語集の用語のページ）を持っていればそれ、無ければシラバスの PDF */
export const sourceUrlOf = (q: { source: string; sourceUrl?: string }): string | undefined => q.sourceUrl ?? syllabusPdf(q.source);
