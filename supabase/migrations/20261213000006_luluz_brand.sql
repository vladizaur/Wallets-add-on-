-- Stage 8: lulu.z picked "2 Honeydew Kokoro" (design/CHOSEN.md, design/luluz-brand/STYLE.md).
-- The name is spelled "lulu.z"; the brand colours follow the new look. SNAQ is not touched.
update businesses
   set name = 'lulu.z',
       brand = '{"bg":"#ebf6ec","fg":"#1b5632","accent":"#8ecb97","logoText":"lulu.z","tagline":"matcha · Amzei"}'::jsonb,
       nearby_message = 'Come try a matcha at lulu.z'
 where slug = 'luluz';
