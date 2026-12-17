const PURE_DIGITS_RE = /^\d+$/;

export function cleanIdText(val) {
  return String(val ?? '').trim();
}

export function validateAssetRecord(asset) {
  const errors = [];
  const advertiser_name = cleanIdText(asset?.advertiser_name);
  const region = cleanIdText(asset?.region);
  const campaign_name = cleanIdText(asset?.campaign_name);
  const product_name = cleanIdText(asset?.product_name);

  if (!advertiser_name) errors.push('请填写「广告户」业务名称');
  if (!region) errors.push('请填写「站点」');
  if (!campaign_name) errors.push('请填写「广告组」业务名称');
  if (!product_name) errors.push('请填写「商品」业务名称');

  const idFields = [
    { key: 'advertiser_id', label: 'advertiser_id' },
    { key: 'store_id', label: 'store_id' },
    { key: 'campaign_id', label: 'campaign_id' },
    { key: 'spu_id', label: 'spu_id' },
  ];

  const cleanedIds = {};
  for (const f of idFields) {
    const v = cleanIdText(asset?.[f.key]);
    cleanedIds[f.key] = v;
    if (!v) {
      errors.push(`请填写 ${f.label}`);
    } else if (!PURE_DIGITS_RE.test(v)) {
      errors.push(`${f.label} 必须是纯数字字符串（不能含空格或字母）`);
    }
  }

  const feishu_chat_id = cleanIdText(asset?.feishu_chat_id);
  const remark = cleanIdText(asset?.remark);

  return {
    valid: errors.length === 0,
    errors,
    normalized: {
      asset_id: cleanIdText(asset?.asset_id),
      advertiser_name,
      region,
      campaign_name,
      product_name,
      ...cleanedIds,
      feishu_chat_id,
      enabled: asset?.enabled !== false,
      remark,
    },
  };
}

export function formatAssetDisplayName(asset) {
  if (!asset) return '';
  const parts = [
    asset.advertiser_name,
    asset.region,
    asset.campaign_name,
    asset.product_name,
  ].filter(Boolean);
  return parts.join(' / ');
}
