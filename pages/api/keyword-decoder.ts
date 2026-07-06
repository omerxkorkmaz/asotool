import type { NextApiRequest, NextApiResponse } from 'next'
import { withApiHandler, sendJson } from '@/lib/api-handler'
import { decodeKeyword } from '@/lib/keyword-decoder'
import { ValidationError } from '@/lib/errors'

async function handler(req: NextApiRequest, res: NextApiResponse) {
  const body = req.method === 'POST' ? req.body : req.query
  const keyword = typeof body.keyword === 'string' ? body.keyword.trim() : ''
  if (!keyword) throw new ValidationError('keyword zorunlu')
  if (keyword.length > 60) throw new ValidationError('keyword en fazla 60 karakter olabilir')

  const country = typeof body.country === 'string' ? body.country : 'tr'
  const lang = typeof body.lang === 'string' ? body.lang : 'tr'
  const myAppId = typeof body.myAppId === 'string' ? body.myAppId : undefined

  const result = await decodeKeyword({ keyword, country, lang, myAppId })
  sendJson(res, result)
}

export default withApiHandler(handler, { methods: ['GET', 'POST'], routeName: 'keyword-decoder' })
