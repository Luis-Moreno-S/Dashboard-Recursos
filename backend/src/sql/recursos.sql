SELECT
  c.QCode + CAST(c.QNumber AS NVARCHAR(5)) Ticket,
  cus.LastName + ' ' + cus.FirstName Names,
  cl.CustomerLevelName,
  u.UnitName,
  r.ResourceName,
  rt.ResourceTypeName,
  r.MaxLockDuration,
  (CASE pr.Status
    WHEN 1 THEN 'Esperando'
    WHEN 2 THEN 'Atención'
    WHEN 3 THEN 'Completado'
    WHEN 4 THEN 'Cancelado'
  END) Status,
  DATEDIFF(MINUTE, c.ReferenceDate, pr.AssignmentTime) Asignado,
  ISNULL(DATEDIFF(MINUTE, pr.ConsumptionStartTime, GETDATE()), 0) Atención,    
  FORMAT(c.ReferenceDate, 'hh:mm tt') AppointmentTime
FROM qf.ProcessResource pr
JOIN qf.Resource r ON pr.ResourceId = r.ResourceId
JOIN qf.ResourceType rt ON r.ResourceTypeId = rt.ResourceTypeId
JOIN qf.Unit u ON r.UnitId = u.UnitId
JOIN qf.ProcessAll p ON pr.ProcessId = p.ProcessId
JOIN qf.CaseAll c ON p.CaseId = c.CaseId
JOIN qf.Customer cus ON c.CustomerId = cus.CustomerId
JOIN qf.CustomerLevel cl ON cus.CustomerLevelId = cl.CustomerLevelId
WHERE pr.Status <> 3
ORDER BY c.ReferenceDate, r.ResourceName