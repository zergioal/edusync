import type { Request, Response, NextFunction } from 'express'
import { PlanillaService } from '../services/planilla.service'
import { NotaExtracurricularService } from '../services/notas-extracurriculares.service'
import { NotasImportarService } from '../services/notas-importar.service'
import { AppError } from '../middlewares/errorHandler'
import { generarHTMLRegistroMateria, type DatosRegistroMateria } from '../templates/registro-materia.template'
import { generarHTMLCentralizadorAsignacion, type DatosCentralizadorAsignacion } from '../templates/centralizador-asignacion.template'
import { generarHTMLCentralizadorSubareas, type DatosCentralizadorSubareas } from '../templates/centralizador-subareas.template'
import { generatePDFLandscape, type TipoHoja } from '../utils/pdf.generator'
import { generateRegistroMateriaExcel, generateRegistroResumenExcel, generateCentralizadorAsignacionExcel, generateCentralizadorSubareasExcel } from '../utils/excel.generator'
import { getInstitucionInfo } from '../utils/institucion.util'

export class PlanillaController {
  private service = new PlanillaService()
  private notaExtracurricularService = new NotaExtracurricularService()
  private notasImportarService = new NotasImportarService()

  get = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const trimestre_id = req.query['trimestre_id'] as string | undefined
      res.json({ data: await this.service.get(req.params['asignacion_id']!, trimestre_id) })
    } catch (e) { next(e) }
  }

  private async buildRegistroData(asignacion_id: string, trimestre_id: string, institucion_id: string): Promise<DatosRegistroMateria> {
    const [data, institucion] = await Promise.all([
      this.service.get(asignacion_id, trimestre_id),
      getInstitucionInfo(institucion_id),
    ])
    const trimestre = data.asignacion.gestion.trimestres.find(t => t.id === trimestre_id)
    return {
      institucion,
      materia:   data.asignacion.materia.nombre,
      campo:     data.asignacion.materia.campo.nombre,
      nivel:     data.asignacion.paralelo.grado.nivel.nombre,
      grado:     data.asignacion.paralelo.grado.nombre,
      paralelo:  data.asignacion.paralelo.letra,
      anno:      data.asignacion.gestion.anno,
      docente:   `${data.asignacion.docente.nombre} ${data.asignacion.docente.apellido}`,
      trimestre: trimestre?.numero ?? 0,
      dimensiones: data.dimensiones.map(d => ({
        id: d.id, nombre: d.nombre, puntaje_max: d.puntaje_max,
        indicadores: d.indicadores.map(i => ({ id: i.id, nombre: i.nombre, fecha_aplicacion: i.fecha_aplicacion })),
      })),
      estudiantes: data.estudiantes,
    }
  }

  private hojaDe(req: Request): TipoHoja {
    return req.query['hoja'] === 'oficio' ? 'oficio' : 'carta'
  }

  getRegistroPdf = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { trimestre_id } = req.query as Record<string, string>
      if (!trimestre_id) throw new AppError(400, 'trimestre_id es requerido', 'MISSING_PARAM')
      const payload = await this.buildRegistroData(req.params['asignacion_id']!, trimestre_id, req.auth!.institucion_id)
      const pdf = await generatePDFLandscape(generarHTMLRegistroMateria(payload, this.hojaDe(req)), this.hojaDe(req))
      res.setHeader('Content-Type', 'application/pdf')
      res.setHeader('Content-Disposition', `attachment; filename="registro_${payload.materia}_T${payload.trimestre}.pdf"`)
      res.send(pdf)
    } catch (e) { next(e) }
  }

  getRegistroExcel = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { trimestre_id, modo } = req.query as Record<string, string>
      if (!trimestre_id) throw new AppError(400, 'trimestre_id es requerido', 'MISSING_PARAM')
      const payload = await this.buildRegistroData(req.params['asignacion_id']!, trimestre_id, req.auth!.institucion_id)
      const esResumen = modo === 'resumen'
      const hoja = this.hojaDe(req)
      const buf = esResumen ? await generateRegistroResumenExcel(payload, hoja) : await generateRegistroMateriaExcel(payload, hoja)
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
      res.setHeader('Content-Disposition', `attachment; filename="registro_${esResumen ? 'resumen_' : ''}${payload.materia}_T${payload.trimestre}.xlsx"`)
      res.send(buf)
    } catch (e) { next(e) }
  }

  private async buildCentralizadorAsignacionData(asignacion_id: string, institucion_id: string): Promise<DatosCentralizadorAsignacion> {
    const [data, institucion] = await Promise.all([
      this.service.getCentralizadorAsignacion(asignacion_id),
      getInstitucionInfo(institucion_id),
    ])
    return {
      institucion,
      materia:    data.asignacion.materia.nombre,
      nivel:      data.asignacion.paralelo.grado.nivel.nombre,
      grado:      data.asignacion.paralelo.grado.nombre,
      paralelo:   data.asignacion.paralelo.letra,
      anno:       data.asignacion.gestion.anno,
      meta:       data.meta,
      trimestres: data.trimestres,
      estudiantes: data.estudiantes,
    }
  }

  getCentralizadorAsignacionPdf = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const payload = await this.buildCentralizadorAsignacionData(req.params['asignacion_id']!, req.auth!.institucion_id)
      const pdf = await generatePDFLandscape(generarHTMLCentralizadorAsignacion(payload))
      res.setHeader('Content-Type', 'application/pdf')
      res.setHeader('Content-Disposition', `attachment; filename="centralizador_${payload.materia}.pdf"`)
      res.send(pdf)
    } catch (e) { next(e) }
  }

  getCentralizadorAsignacionExcel = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const payload = await this.buildCentralizadorAsignacionData(req.params['asignacion_id']!, req.auth!.institucion_id)
      const buf = await generateCentralizadorAsignacionExcel(payload)
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
      res.setHeader('Content-Disposition', `attachment; filename="centralizador_${payload.materia}.xlsx"`)
      res.send(buf)
    } catch (e) { next(e) }
  }

  getMia = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { trimestre_id } = req.query as Record<string, string>
      if (!trimestre_id) throw new AppError(400, 'trimestre_id es requerido', 'MISSING_PARAM')
      res.json({ data: await this.service.getMia(req.auth!.usuario_id, trimestre_id, req.auth!.institucion_id) })
    } catch (e) { next(e) }
  }

  getHijo = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { trimestre_id } = req.query as Record<string, string>
      if (!trimestre_id) throw new AppError(400, 'trimestre_id es requerido', 'MISSING_PARAM')
      res.json({
        data: await this.service.getHijo(
          req.auth!.usuario_id,
          req.params['estudiante_id']!,
          trimestre_id,
          req.auth!.institucion_id,
        ),
      })
    } catch (e) { next(e) }
  }

  getCentralizadorAsignacion = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      res.json({ data: await this.service.getCentralizadorAsignacion(req.params['asignacion_id']!) })
    } catch (e) { next(e) }
  }

  getCentralizadorSubareas = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { trimestre_id } = req.query as Record<string, string>
      if (!trimestre_id) throw new AppError(400, 'trimestre_id es requerido', 'MISSING_PARAM')
      res.json({ data: await this.service.getCentralizadorSubareas(req.params['asignacion_id']!, trimestre_id) })
    } catch (e) { next(e) }
  }

  getCentralizadorSubareasPdf = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { trimestre_id } = req.query as Record<string, string>
      if (!trimestre_id) throw new AppError(400, 'trimestre_id es requerido', 'MISSING_PARAM')
      const [data, institucion] = await Promise.all([
        this.service.getCentralizadorSubareas(req.params['asignacion_id']!, trimestre_id),
        getInstitucionInfo(req.auth!.institucion_id),
      ])
      const payload: DatosCentralizadorSubareas = { ...data, institucion }
      const pdf = await generatePDFLandscape(generarHTMLCentralizadorSubareas(payload))
      res.setHeader('Content-Type', 'application/pdf')
      res.setHeader('Content-Disposition', `attachment; filename="centralizador_subareas_${data.area_padre}.pdf"`)
      res.send(pdf)
    } catch (e) { next(e) }
  }

  getCentralizadorSubareasExcel = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { trimestre_id } = req.query as Record<string, string>
      if (!trimestre_id) throw new AppError(400, 'trimestre_id es requerido', 'MISSING_PARAM')
      const data = await this.service.getCentralizadorSubareas(req.params['asignacion_id']!, trimestre_id)
      const buf = await generateCentralizadorSubareasExcel(data)
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
      res.setHeader('Content-Disposition', `attachment; filename="centralizador_subareas_${data.area_padre}.xlsx"`)
      res.send(buf)
    } catch (e) { next(e) }
  }

  getParaStaff = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { trimestre_id } = req.query as Record<string, string>
      if (!trimestre_id) throw new AppError(400, 'trimestre_id es requerido', 'MISSING_PARAM')
      res.json({
        data: await this.service.getParaStaff(
          req.params['estudiante_id']!,
          trimestre_id,
          req.auth!.institucion_id,
        ),
      })
    } catch (e) { next(e) }
  }

  getNotaExtracurricular = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const trimestre_id = req.query['trimestre_id'] as string | undefined
      if (!trimestre_id) throw new AppError(400, 'trimestre_id es requerido', 'MISSING_PARAM')
      res.json({
        data: await this.notaExtracurricularService.list(req.params['asignacion_id']!, trimestre_id, req.auth!.institucion_id),
      })
    } catch (e) { next(e) }
  }

  putNotaExtracurricular = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const trimestre_id = req.query['trimestre_id'] as string | undefined
      if (!trimestre_id) throw new AppError(400, 'trimestre_id es requerido', 'MISSING_PARAM')
      const entries = req.body as { estudiante_id: string; valor: number | null; motivo?: string }[]
      if (!Array.isArray(entries)) throw new AppError(400, 'Se esperaba un array de entradas', 'VALIDATION')
      res.json({
        data: await this.notaExtracurricularService.upsertBulk(
          req.params['asignacion_id']!, trimestre_id, entries, req.auth!.usuario_id, req.auth!.institucion_id,
        ),
      })
    } catch (e) { next(e) }
  }

  getPlantillaNotas = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { trimestre_id } = req.query as Record<string, string>
      if (!trimestre_id) throw new AppError(400, 'trimestre_id es requerido', 'MISSING_PARAM')
      const buf = await this.notasImportarService.generarPlantilla(req.params['asignacion_id']!, trimestre_id, req.auth!.usuario_id)
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
      res.setHeader('Content-Disposition', 'attachment; filename="plantilla_notas.xlsx"')
      res.send(buf)
    } catch (e) { next(e) }
  }

  postImportarNotas = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { trimestre_id } = req.query as Record<string, string>
      if (!trimestre_id) throw new AppError(400, 'trimestre_id es requerido', 'MISSING_PARAM')
      if (!req.file) throw new AppError(400, 'No se recibió ningún archivo', 'MISSING_FILE')
      res.json({
        data: await this.notasImportarService.importar(
          req.params['asignacion_id']!, trimestre_id, req.auth!.usuario_id, req.file.buffer,
        ),
      })
    } catch (e) { next(e) }
  }
}
