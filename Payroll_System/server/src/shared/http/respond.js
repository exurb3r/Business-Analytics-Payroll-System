export const sendData = (res, data, status = 200) =>
  res.status(status).json({ success: true, data });

export const sendList = (res, items, meta) =>
  res.json({ success: true, data: items, meta });
