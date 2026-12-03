import { PrismaClient, ChallengeCategory } from '@prisma/client';
const prisma = new PrismaClient();

async function main() {
  const achievements = [
    { code: 'FIRST_WIN', nameAr: 'الانتصار الأول', nameEn: 'First Win', descriptionAr: 'الفوز بأول مباراة في غرفة التحديات.', descriptionEn: 'Win your first Challenge Room match.', xpReward: 200, icon: 'trophy' },
    { code: 'FINAL_SURVIVOR', nameAr: 'الناجي الأخير', nameEn: 'The Last Survivor', descriptionAr: 'الصمود حتى الجولة النهائية.', descriptionEn: 'Survive until the final round.', xpReward: 500, icon: 'crown' },
    { code: 'CHALLENGE_MASTER', nameAr: 'سيد التحديات', nameEn: 'Challenge Master', descriptionAr: 'اجتياز 10 جولات بنجاح.', descriptionEn: 'Pass 10 rounds successfully.', xpReward: 300, icon: 'sparkles' }
  ];
  for (const a of achievements) {
    await prisma.achievement.upsert({ where: { code: a.code }, update: a, create: a });
  }

  const challenges = [
    {
      category: ChallengeCategory.FOCUS, difficulty: 1,
      titleAr: 'توازن القلم السريع', titleEn: 'Quick Pen Balance',
      descriptionAr: 'وازن قلماً أفقياً على إصبع السبابة لمدة 8 ثوانٍ.', descriptionEn: 'Balance a pen horizontally on your index finger for 8 seconds.',
      instructionsAr: 'أظهر يدك والقلم بالكامل داخل الإطار.', instructionsEn: 'Keep your hand and pen clearly visible in frame.',
      successCriteriaAr: 'بقاء القلم متوازناً لمدة 8 ثوانٍ.', successCriteriaEn: 'Pen remains balanced for 8 seconds.',
      evaluationRubric: { requiredSeconds: 8, object: 'pen' }, executionSeconds: 30, recordingSeconds: 15
    },
    {
      category: ChallengeCategory.DRAWING, difficulty: 2,
      titleAr: 'ارسم رائد فضاء في 12 ثانية', titleEn: 'Draw an Astronaut in 12 Seconds',
      descriptionAr: 'ارسم رائد فضاء بخوذة على ورقة وأظهره للكاميرا.', descriptionEn: 'Draw an astronaut with a helmet on paper and show it to the camera.',
      instructionsAr: 'جهّز ورقة وقلماً قبل بدء التسجيل.', instructionsEn: 'Prepare paper and pen before recording.',
      successCriteriaAr: 'ظهور رسم واضح لرائد فضاء على الورقة.', successCriteriaEn: 'Clear drawing of an astronaut shown on paper.',
      evaluationRubric: { requiredElements: ['paper', 'drawing', 'astronaut'] }, executionSeconds: 25, recordingSeconds: 15
    },
    {
      category: ChallengeCategory.MEMORY, difficulty: 3,
      titleAr: 'العد التنازلي المزدوج', titleEn: 'Reverse Step Countdown',
      descriptionAr: 'اذكر الأرقام من 30 إلى 0 بطرح 3 في كل خطوة بصوت واضح.', descriptionEn: 'Recite numbers from 30 down to 0 subtracting 3 each step clearly.',
      instructionsAr: 'انظر للكاميرا وابدأ: 30، 27، 24... حتى 0.', instructionsEn: 'Look at the camera and recite 30, 27, 24... down to 0.',
      successCriteriaAr: 'ذكر التسلسل الصحيح بوضوح.', successCriteriaEn: 'Correctly vocalize the sequence.',
      evaluationRubric: { sequence: [30, 27, 24, 21, 18, 15, 12, 9, 6, 3, 0] }, executionSeconds: 20, recordingSeconds: 15
    },
    {
      category: ChallengeCategory.OBSERVATION, difficulty: 4,
      titleAr: 'ثلاثة أشياء زرقاء', titleEn: 'Three Blue Objects',
      descriptionAr: 'اجمع 3 أغراض منزلية آمنة باللون الأزرق وأظهرها أمام الكاميرا.', descriptionEn: 'Gather 3 safe household blue objects and show them together on camera.',
      instructionsAr: 'أظهر الأغراض الثلاثة معاً بوضوح.', instructionsEn: 'Show all three blue items simultaneously.',
      successCriteriaAr: 'ظهور 3 أغراض زرقاء في وقت واحد.', successCriteriaEn: 'Three distinct blue items visible simultaneously.',
      evaluationRubric: { itemCount: 3, requiredColor: 'blue' }, executionSeconds: 35, recordingSeconds: 12
    }
  ];
  for (const c of challenges) {
    await prisma.challenge.create({ data: c });
  }
}
main().finally(() => prisma.$disconnect());
