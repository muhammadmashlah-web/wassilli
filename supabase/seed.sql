-- Production-safe seed: default service categories + business settings.
-- No customers, businesses or orders are invented here.
insert into public.service_categories(name, description, icon, kind, sort_order) values
 ('توصيل طرد أو غرض','أي غرض من مكان لمكان','package','parcel',1),
 ('طلب من محل','منجيبلك طلبك من المحل','store','shop',2),
 ('طلبات شي إن','استلام طلبيات SHEIN','shopping-bag','shein',3),
 ('أوراق ووثائق','مغلفات وأوراق رسمية','file-text','documents',4),
 ('توصيل طبي','أوراق ومغلفات طبية مختومة','stethoscope','medical',5),
 ('مشتريات','منشتريلك ومنوصّلك','shopping-cart','purchases',6),
 ('توصيل مجدول','حدد موعد مسبق','calendar-clock','scheduled',7),
 ('طلب خاص','احكيلنا شو بدك','sparkles','custom',8)
on conflict do nothing;

insert into public.business_settings(id, data) values (1, '{
  "brandName": "وصّللي", "brandNameLatin": "Wassilli", "logoUrl": "",
  "colors": {"primary": "#FF6B00", "primaryDark": "#E85D04"},
  "contactPhone": "963945822424", "whatsappNumber": "963945822424", "cityName": "مدينة إدلب",
  "serviceArea": {"center": {"lat": 35.93062, "lng": 36.63393}, "radiusKm": 6, "zoom": 14},
  "hours": {"0": {"open":"09:00","close":"21:00"}, "1": {"open":"09:00","close":"21:00"}, "2": {"open":"09:00","close":"21:00"},
            "3": {"open":"09:00","close":"21:00"}, "4": {"open":"09:00","close":"21:00"}, "5": null, "6": {"open":"09:00","close":"21:00"}},
  "currency": {"code": "SYP", "label": "ل.س"},
  "pricing": {"enabled": false, "baseFee": null, "perKm": null, "includedKm": null, "urgencySurcharge": null,
              "waitingPerMinute": null, "returnTripPercent": null, "zones": []},
  "allowScheduledWhileBusy": true, "medicalSpecimensEnabled": false,
  "content": {"welcomeTitle": "أهلاً وسهلاً 👋", "welcomeQuestion": "شو بدك نوصّلك اليوم؟",
              "welcomeSubtitle": "خدمة توصيل ضمن مدينة إدلب، من باب لباب.",
              "aboutText": "وصّللي خدمة توصيل محلية بالموتور ضمن مدينة إدلب."},
  "notifications": {"whatsappBusinessApiEnabled": false}
}'::jsonb) on conflict (id) do nothing;
