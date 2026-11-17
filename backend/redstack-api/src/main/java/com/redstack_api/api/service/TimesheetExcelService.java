package com.redstack_api.api.service;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.format.DateTimeFormatter;
import java.time.format.TextStyle;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

import org.apache.poi.ss.usermodel.*;
import org.apache.poi.ss.util.CellRangeAddress;
import org.apache.poi.ss.util.RegionUtil;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Service;

@Service
public class TimesheetExcelService {

    private static final DateTimeFormatter DATE_FORMAT = DateTimeFormatter.ofPattern("dd/MM/yyyy");

    public byte[] generate(Map<String, Object> report, boolean overtime)
            throws Exception {

        @SuppressWarnings("unchecked")
        Map<String, Object> employee = (Map<String, Object>) report.get("employee");

        String month = String.valueOf(report.get("month"));
        YearMonth selectedMonth = YearMonth.parse(month);

        String employeeName = employee.get("first_name") + " " + employee.get("last_name");

        String title = overtime
                ? "Daily Overtime Report"
                : "Monthly Timesheet";

        try (XSSFWorkbook workbook = new XSSFWorkbook();
                ByteArrayOutputStream output = new ByteArrayOutputStream()) {

            Sheet sheet = workbook.createSheet(
                    overtime ? "Daily OT Report" : "Daily Timesheet");

            sheet.setDefaultRowHeightInPoints(17.0f);

            // Optimized column widths to fill the landscape A4 page width nicely
            sheet.setColumnWidth(1, 14 * 256); // Col B: Date
            sheet.setColumnWidth(2, 12 * 256); // Col C: Day
            sheet.setColumnWidth(3, 11 * 256); // Col D: Time In
            sheet.setColumnWidth(4, 11 * 256); // Col E: Time Out
            sheet.setColumnWidth(5, 11 * 256); // Col F: Hours (part 1)
            sheet.setColumnWidth(6, 11 * 256); // Col G: Hours (part 2)

            // Description of Work (Cols H to O -> 8 columns wide)
            for (int i = 7; i <= 14; i++) {
                sheet.setColumnWidth(i, 11 * 256);
            }

            // File Name (Cols P to S -> 4 columns wide)
            for (int i = 15; i <= 18; i++) {
                sheet.setColumnWidth(i, 13 * 256);
            }

            // Landscape A4 print setup with narrow margins to maximize printable area
            PrintSetup printSetup = sheet.getPrintSetup();
            printSetup.setLandscape(true);
            printSetup.setPaperSize(PrintSetup.A4_PAPERSIZE);

            sheet.setFitToPage(true);
            printSetup.setFitWidth((short) 1);
            printSetup.setFitHeight((short) 1);

            // Set narrow sheet margins (in inches)
            sheet.setMargin(PageMargin.LEFT, 0.4);
            sheet.setMargin(PageMargin.RIGHT, 0.4);
            sheet.setMargin(PageMargin.TOP, 0.5);
            sheet.setMargin(PageMargin.BOTTOM, 0.5);

            // Base Font (Calibri 11)
            Font baseFont = workbook.createFont();
            baseFont.setFontName("Calibri");
            baseFont.setFontHeightInPoints((short) 12);

            Font boldFont = workbook.createFont();
            boldFont.setFontName("Calibri");
            boldFont.setFontHeightInPoints((short) 12);
            boldFont.setBold(true);

            Font titleFont = workbook.createFont();
            titleFont.setFontName("Calibri");
            titleFont.setFontHeightInPoints((short) 16);
            titleFont.setBold(true);

            Font totalLabelFont = workbook.createFont();
            totalLabelFont.setFontName("Calibri");
            totalLabelFont.setFontHeightInPoints((short) 14);
            totalLabelFont.setBold(true);

            // Styles
            CellStyle titleStyle = workbook.createCellStyle();
            titleStyle.setFont(titleFont);

            CellStyle labelBoldStyle = workbook.createCellStyle();
            labelBoldStyle.setFont(boldFont);
            labelBoldStyle.setAlignment(HorizontalAlignment.LEFT);
            labelBoldStyle.setVerticalAlignment(VerticalAlignment.CENTER);

            CellStyle underlineFieldStyle = workbook.createCellStyle();
            underlineFieldStyle.setFont(baseFont);
            underlineFieldStyle.setAlignment(HorizontalAlignment.LEFT);
            underlineFieldStyle.setVerticalAlignment(VerticalAlignment.CENTER);
            underlineFieldStyle.setBorderBottom(BorderStyle.THIN);

            CellStyle regularStyle = workbook.createCellStyle();
            regularStyle.setFont(baseFont);

            CellStyle tableHeaderStyle = workbook.createCellStyle();
            tableHeaderStyle.setFont(baseFont);
            tableHeaderStyle.setAlignment(HorizontalAlignment.CENTER);
            tableHeaderStyle.setVerticalAlignment(VerticalAlignment.CENTER);

            CellStyle dateDayStyle = workbook.createCellStyle();
            dateDayStyle.setFont(baseFont);
            dateDayStyle.setAlignment(HorizontalAlignment.LEFT);
            dateDayStyle.setVerticalAlignment(VerticalAlignment.CENTER);
            dateDayStyle.setWrapText(true);
            dateDayStyle.setBorderTop(BorderStyle.THIN);
            dateDayStyle.setBorderBottom(BorderStyle.THIN);
            dateDayStyle.setBorderLeft(BorderStyle.THIN);
            dateDayStyle.setBorderRight(BorderStyle.THIN);

            CellStyle timeStyle = workbook.createCellStyle();
            timeStyle.setFont(baseFont);
            timeStyle.setAlignment(HorizontalAlignment.CENTER);
            timeStyle.setVerticalAlignment(VerticalAlignment.CENTER);
            timeStyle.setBorderTop(BorderStyle.THIN);
            timeStyle.setBorderBottom(BorderStyle.THIN);
            timeStyle.setBorderLeft(BorderStyle.THIN);
            timeStyle.setBorderRight(BorderStyle.THIN);

            CellStyle numberStyle = workbook.createCellStyle();
            numberStyle.cloneStyleFrom(timeStyle);
            numberStyle.setDataFormat(
                    workbook.createDataFormat().getFormat("0.00"));

            CellStyle textBodyStyle = workbook.createCellStyle();
            textBodyStyle.setFont(baseFont);
            textBodyStyle.setWrapText(true);
            textBodyStyle.setBorderTop(BorderStyle.THIN);
            textBodyStyle.setBorderBottom(BorderStyle.THIN);
            textBodyStyle.setBorderLeft(BorderStyle.THIN);
            textBodyStyle.setBorderRight(BorderStyle.THIN);

            CellStyle totalLabelStyle = workbook.createCellStyle();
            totalLabelStyle.setFont(totalLabelFont);

            CellStyle totalValueStyle = workbook.createCellStyle();
            totalValueStyle.setFont(baseFont);
            totalValueStyle.setDataFormat(
                    workbook.createDataFormat().getFormat("0.00"));

            // Row 2 (index 1): Main Title in D2
            Row row2 = sheet.createRow(1);
            row2.setHeightInPoints(21.0f);
            Cell titleCell = row2.createCell(3); // D2
            titleCell.setCellValue(title);
            titleCell.setCellStyle(titleStyle);

            // Row 3 (index 2): "For Month OF :" in P3
            Row row3 = sheet.createRow(2);
            Cell forMonthLabel = row3.createCell(15); // P3
            forMonthLabel.setCellValue("For Month OF :");
            forMonthLabel.setCellStyle(regularStyle);

            // Row 4 (index 3): Company Name in B4, Value merged D4:F4
            Row row4 = sheet.createRow(3);
            Cell companyLabel = row4.createCell(1); // B4
            companyLabel.setCellValue("Company Name:");
            companyLabel.setCellStyle(labelBoldStyle);

            Cell companyVal = row4.createCell(3); // D4
            companyVal.setCellValue("REDSTACK (M) Sdn Bhd");
            companyVal.setCellStyle(underlineFieldStyle);
            CellRangeAddress companyRange = new CellRangeAddress(3, 3, 3, 5); // D4:F4
            sheet.addMergedRegion(companyRange);
            RegionUtil.setBorderBottom(BorderStyle.THIN, companyRange, sheet);

            // Row 5 (index 4): Name/Position in B5:C5, Employee Name in D5:H5, Month in P5,
            // Year in Q5
            Row row5 = sheet.createRow(4);
            Cell nameLabel = row5.createCell(1); // B5
            nameLabel.setCellValue("Name, Position: ");
            nameLabel.setCellStyle(labelBoldStyle);
            sheet.addMergedRegion(new CellRangeAddress(4, 4, 1, 2)); // B5:C5

            Cell nameVal = row5.createCell(3); // D5
            nameVal.setCellValue(employeeName);
            nameVal.setCellStyle(underlineFieldStyle);
            CellRangeAddress nameRange = new CellRangeAddress(4, 4, 3, 7); // D5:H5
            sheet.addMergedRegion(nameRange);
            RegionUtil.setBorderBottom(BorderStyle.THIN, nameRange, sheet);

            String monthDisplay = selectedMonth.getMonth()
                    .getDisplayName(TextStyle.FULL, Locale.ENGLISH);
            Cell monthVal = row5.createCell(15); // P5
            monthVal.setCellValue(monthDisplay);
            monthVal.setCellStyle(regularStyle);

            Cell yearVal = row5.createCell(16); // Q5
            yearVal.setCellValue(selectedMonth.getYear());
            yearVal.setCellStyle(regularStyle);

            // Row 6 (index 5): Spacer row height 15.75
            Row row6 = sheet.createRow(5);
            row6.setHeightInPoints(15.75f);

            // Rows 7 & 8 (indices 6 & 7): Table Headers matching exact column spans
            String[] headers = overtime
                    ? new String[] {
                            "Date", "Day", "OT Clock In", "OT Clock Out",
                            "OT Hours", "Assignments", "File Names"
                    }
                    : new String[] {
                            "Date & Day", "Time", "In", "Out",
                            "No. of hour", "Description of Work", "File Name"
                    };

            Row headerRow1 = sheet.createRow(6); // Row 7
            Row headerRow2 = sheet.createRow(7); // Row 8

            // B7:C8 - Date & Day
            Cell dateHeader = headerRow1.createCell(1);
            dateHeader.setCellValue(overtime ? headers[0] + " & " + headers[1] : headers[0]);
            dateHeader.setCellStyle(tableHeaderStyle);
            CellRangeAddress dateHeaderRange = new CellRangeAddress(6, 7, 1, 2); // B7:C8
            sheet.addMergedRegion(dateHeaderRange);
            applyHeaderBorder(dateHeaderRange, sheet, true);

            // D7:E7 - Time
            Cell timeHeader = headerRow1.createCell(3);
            timeHeader.setCellValue(overtime ? "OT Time" : headers[1]);
            timeHeader.setCellStyle(tableHeaderStyle);
            CellRangeAddress timeHeaderRange = new CellRangeAddress(6, 6, 3, 4); // D7:E7
            sheet.addMergedRegion(timeHeaderRange);
            applyHeaderBorder(timeHeaderRange, sheet, false);

            // D8 & E8 - In / Out
            Cell inHeader = headerRow2.createCell(3);
            inHeader.setCellValue(overtime ? headers[2] : headers[2]);
            inHeader.setCellStyle(tableHeaderStyle);
            CellRangeAddress inRange = new CellRangeAddress(7, 7, 3, 3);
            applyHeaderBorder(inRange, sheet, false);

            Cell outHeader = headerRow2.createCell(4);
            outHeader.setCellValue(overtime ? headers[3] : headers[3]);
            outHeader.setCellStyle(tableHeaderStyle);
            CellRangeAddress outRange = new CellRangeAddress(7, 7, 4, 4);
            applyHeaderBorder(outRange, sheet, false);

            // F7:G8 - No. of hour / OT Hours
            Cell hoursHeader = headerRow1.createCell(5);
            hoursHeader.setCellValue(headers[4]);
            hoursHeader.setCellStyle(tableHeaderStyle);
            CellRangeAddress hoursHeaderRange = new CellRangeAddress(6, 7, 5, 6); // F7:G8
            sheet.addMergedRegion(hoursHeaderRange);
            applyHeaderBorder(hoursHeaderRange, sheet, false);

            // H7:O8 - Description of Work / Assignments
            Cell descHeader = headerRow1.createCell(7);
            descHeader.setCellValue(headers[5]);
            descHeader.setCellStyle(tableHeaderStyle);
            CellRangeAddress descHeaderRange = new CellRangeAddress(6, 7, 7, 14); // H7:O8
            sheet.addMergedRegion(descHeaderRange);
            applyHeaderBorder(descHeaderRange, sheet, false);

            // P7:S8 - File Name / File Names
            Cell fileHeader = headerRow1.createCell(15);
            fileHeader.setCellValue(headers[6]);
            fileHeader.setCellStyle(tableHeaderStyle);
            CellRangeAddress fileHeaderRange = new CellRangeAddress(6, 7, 15, 18); // P7:S8
            sheet.addMergedRegion(fileHeaderRange);
            applyHeaderBorder(fileHeaderRange, sheet, false);

            // Group database records by date
            Map<LocalDate, Map<String, Object>> dailyRecords = new LinkedHashMap<>();

            if (overtime) {
                Object overtimeObj = report.get("overtime");
                if (overtimeObj instanceof List<?>) {
                    for (Object item : (List<?>) overtimeObj) {
                        @SuppressWarnings("unchecked")
                        Map<String, Object> record = (Map<String, Object>) item;

                        LocalDate date = LocalDate.parse(
                                String.valueOf(record.get("ot_date")));

                        Map<String, Object> daily = dailyRecords.computeIfAbsent(
                                date, key -> new LinkedHashMap<>());

                        BigDecimal previous = (BigDecimal) daily.getOrDefault(
                                "hours", BigDecimal.ZERO);

                        BigDecimal hours = toBigDecimal(record.get("ot_hours"));

                        daily.put("hours", previous.add(hours));

                        appendValue(daily, "clock_in",
                                record.get("ot_clock_in"));
                        appendValue(daily, "clock_out",
                                record.get("ot_clock_out"));
                        appendAssignments(
                                daily,
                                record.get("assignments"),
                                record.get("assignment_progress"));
                    }
                }
            } else {
                Object attendanceObj = report.get("attendance");
                if (attendanceObj instanceof List<?>) {
                    for (Object item : (List<?>) attendanceObj) {
                        @SuppressWarnings("unchecked")
                        Map<String, Object> record = (Map<String, Object>) item;

                        LocalDate date = LocalDate.parse(
                                String.valueOf(record.get("attendance_date")));

                        Map<String, Object> daily = dailyRecords.computeIfAbsent(
                                date, key -> new LinkedHashMap<>());

                        daily.put("clock_in", record.get("check_in_at"));
                        daily.put("clock_out", record.get("check_out_at"));
                        daily.put("hours",
                                toBigDecimal(record.get("normal_hours")));

                        appendAssignments(
                                daily,
                                record.get("assignments"),
                                record.get("assignment_progress"));
                    }
                }
            }

            // Create one row for every calendar day starting at Row 9 (index 8)
            int startDataRow = 8; // Row 9 (0-based index 8)
            int rowNumber = startDataRow;
            BigDecimal totalHours = BigDecimal.ZERO;

            for (int day = 1; day <= selectedMonth.lengthOfMonth(); day++) {
                LocalDate date = selectedMonth.atDay(day);

                Map<String, Object> daily = dailyRecords.getOrDefault(
                        date, new LinkedHashMap<>());

                Row row = sheet.createRow(rowNumber);

                // B & C: Date (B) and Day (C)
                setText(row, 1, date.format(DATE_FORMAT), dateDayStyle);
                setText(row, 2, date.getDayOfWeek().name(), timeStyle);

                // D & E: Time In (D) and Time Out (E)
                setText(row, 3, formatTime(daily.get("clock_in")), timeStyle);
                setText(row, 4, formatTime(daily.get("clock_out")), timeStyle);

                // F:G merged: Hours
                BigDecimal hours = toBigDecimal(daily.get("hours"));
                totalHours = totalHours.add(hours);

                Cell hoursCell = row.createCell(5);
                hoursCell.setCellValue(hours.doubleValue());
                hoursCell.setCellStyle(numberStyle);
                CellRangeAddress hoursRange = new CellRangeAddress(rowNumber, rowNumber, 5, 6); // F:G
                sheet.addMergedRegion(hoursRange);
                applyGridBorder(hoursRange, sheet);

                // H:O merged: Assignments
                setText(row, 7,
                        joinValues(daily.get("assignments")), textBodyStyle);
                CellRangeAddress descRange = new CellRangeAddress(rowNumber, rowNumber, 7, 14); // H:O
                sheet.addMergedRegion(descRange);
                applyGridBorder(descRange, sheet);

                // P:S merged: File Names
                setText(row, 15,
                        joinValues(daily.get("file_names")), textBodyStyle);
                CellRangeAddress fileRange = new CellRangeAddress(rowNumber, rowNumber, 15, 18); // P:S
                sheet.addMergedRegion(fileRange);
                applyGridBorder(fileRange, sheet);

                rowNumber++;
            }

            // Buffer row after last day
            // Row bufferRow = sheet.createRow(rowNumber);
            sheet.addMergedRegion(new CellRangeAddress(rowNumber, rowNumber, 5, 6)); // F:G
            sheet.addMergedRegion(new CellRangeAddress(rowNumber, rowNumber, 7, 14)); // H:O
            sheet.addMergedRegion(new CellRangeAddress(rowNumber, rowNumber, 15, 18)); // P:S
            rowNumber++;

            // Monthly Total Row
            Row totalRow = sheet.createRow(rowNumber);
            totalRow.setHeightInPoints(18.75f);
            Cell totalLabelCell = totalRow.createCell(1); // Column B
            totalLabelCell.setCellValue("TOTAL HOUR:");
            totalLabelCell.setCellStyle(totalLabelStyle);

            Cell totalCell = totalRow.createCell(5); // Column F
            totalCell.setCellValue(
                    totalHours.setScale(2, RoundingMode.HALF_UP)
                            .doubleValue());
            totalCell.setCellStyle(totalValueStyle);
            rowNumber++;

            // Spacer Row
            Row postTotalSpacer = sheet.createRow(rowNumber);
            postTotalSpacer.setHeightInPoints(18.75f);
            rowNumber++;

            // Footer Sign-off Block
            Row signHeaderRow = sheet.createRow(rowNumber++);
            signHeaderRow.createCell(1).setCellValue("Prepared By:"); // B43
            signHeaderRow.createCell(3).setCellFormula("D5"); // D43
            signHeaderRow.createCell(6).setCellValue("Checked By:"); // G43
            signHeaderRow.createCell(15).setCellValue("Verified By:"); // P43

            rowNumber++; // Blank signature space row

            Row signLineRow = sheet.createRow(rowNumber++); // Signature underlines
            RegionUtil.setBorderBottom(BorderStyle.THIN,
                    new CellRangeAddress(signLineRow.getRowNum(), signLineRow.getRowNum(), 1, 3), sheet); // B45:D45
            RegionUtil.setBorderBottom(BorderStyle.THIN,
                    new CellRangeAddress(signLineRow.getRowNum(), signLineRow.getRowNum(), 6, 9), sheet); // G45:J45
            RegionUtil.setBorderBottom(BorderStyle.THIN,
                    new CellRangeAddress(signLineRow.getRowNum(), signLineRow.getRowNum(), 15, 17), sheet); // P45:R45

            Row signNameRow = sheet.createRow(rowNumber++); // Name row
            signNameRow.createCell(1).setCellValue("Name:"); // B46
            signNameRow.createCell(6).setCellValue("Name:"); // G46
            signNameRow.createCell(15).setCellValue("Name:"); // P46

            Row signDateRow = sheet.createRow(rowNumber); // Date row
            signDateRow.createCell(1).setCellValue("Date:"); // B47
            signDateRow.createCell(6).setCellValue("Date:"); // G47
            signDateRow.createCell(15).setCellValue("Date:"); // P47

            // Logo placement matching template TwoCellAnchor
            try (InputStream logoStream = new ClassPathResource("rslogo.png").getInputStream()) {

                byte[] imageBytes = logoStream.readAllBytes();
                int pictureIndex = workbook.addPicture(
                        imageBytes, Workbook.PICTURE_TYPE_PNG);

                Drawing<?> drawing = sheet.createDrawingPatriarch();
                CreationHelper helper = workbook.getCreationHelper();
                ClientAnchor anchor = helper.createClientAnchor();

                anchor.setAnchorType(ClientAnchor.AnchorType.MOVE_DONT_RESIZE);

                // Only set the starting top-left cell
                anchor.setCol1(1);
                anchor.setRow1(1);

                Picture picture = drawing.createPicture(anchor, pictureIndex);

                // Automatically sets Col2/Row2/Dx2/Dy2 based on the image's natural aspect
                // ratio
                // Pass 1.0 for 100% original size, or a scale factor like 0.5 to shrink it
                // proportionally
                picture.resize(.07);

            } catch (Exception ignored) {
                // Workbook still generates if the logo is unavailable.
            }

            workbook.write(output);
            return output.toByteArray();
        }
    }

    private void applyHeaderBorder(CellRangeAddress region, Sheet sheet, boolean isFirstCol) {
        RegionUtil.setBorderTop(BorderStyle.THIN, region, sheet);
        RegionUtil.setBorderBottom(BorderStyle.THIN, region, sheet);
        RegionUtil.setBorderLeft(isFirstCol ? BorderStyle.THIN : BorderStyle.THIN, region, sheet);
        RegionUtil.setBorderRight(BorderStyle.THIN, region, sheet);
    }

    private void applyGridBorder(CellRangeAddress region, Sheet sheet) {
        RegionUtil.setBorderTop(BorderStyle.THIN, region, sheet);
        RegionUtil.setBorderBottom(BorderStyle.THIN, region, sheet);
        RegionUtil.setBorderLeft(BorderStyle.THIN, region, sheet);
        RegionUtil.setBorderRight(BorderStyle.THIN, region, sheet);
    }

    private void setText(
            Row row, int column, String value, CellStyle style) {

        Cell cell = row.createCell(column);
        cell.setCellValue(value == null ? "" : value);
        cell.setCellStyle(style);
    }

    private BigDecimal toBigDecimal(Object value) {
        if (value instanceof Number number) {
            return BigDecimal.valueOf(number.doubleValue());
        }

        try {
            return new BigDecimal(String.valueOf(value));
        } catch (Exception ignored) {
            return BigDecimal.ZERO;
        }
    }

    private String formatTime(Object value) {
        if (value == null)
            return "";

        String text = String.valueOf(value);
        return text.length() >= 16 ? text.substring(11, 16) : text;
    }

    private void appendValue(
            Map<String, Object> daily, String key, Object value) {

        if (value == null)
            return;

        String previous = String.valueOf(
                daily.getOrDefault(key, ""));

        String next = String.valueOf(value);

        daily.put(key, previous.isBlank()
                ? formatTime(next)
                : previous + ", " + formatTime(next));
    }

    private void appendAssignments(
            Map<String, Object> daily,
            Object jsonValue,
            Object progressValue) {

        if (jsonValue == null)
            return;

        try {
            com.fasterxml.jackson.databind.ObjectMapper mapper = new com.fasterxml.jackson.databind.ObjectMapper();

            var assignmentNodes = mapper.readTree(String.valueOf(jsonValue));

            if (assignmentNodes == null || !assignmentNodes.isArray()) {
                return;
            }

            // Read latest progress, matched by assignment_id.
            // Empty assignment IDs are also supported for "Other" work.
            Map<String, String> progressMap = new LinkedHashMap<>();

            if (progressValue != null) {
                var progressNodes = mapper.readTree(String.valueOf(progressValue));

                if (progressNodes != null && progressNodes.isArray()) {
                    for (var node : progressNodes) {

                        String assignmentId = node.path("assignment_id").asText("");

                        String progress = node.path("progress").asText("");

                        if (!progress.isBlank()) {
                            progressMap.put(
                                    assignmentId,
                                    progress + "%");
                        }
                    }
                }
            }

            @SuppressWarnings("unchecked")
            Map<String, String> assignments = (Map<String, String>) daily.computeIfAbsent(
                    "assignments",
                    key -> new LinkedHashMap<String, String>());

            @SuppressWarnings("unchecked")
            List<String> files = (List<String>) daily.computeIfAbsent(
                    "file_names",
                    key -> new ArrayList<String>());

            for (var node : assignmentNodes) {

                String assignmentId = node.path("assignment_id").asText("");

                String name = firstNonBlank(
                        node.path("name").asText(null),
                        node.path("project_name").asText(null),
                        "Other work");

                // Use description first, then assignment_notes.
                String description = firstNonBlank(
                        node.path("description").asText(null),
                        node.path("assignment_notes").asText(null),
                        "—");

                String traits = firstNonBlank(
                        node.path("traits").asText(null),
                        "—");

                String level = firstNonBlank(
                        node.path("level").asText(null),
                        "—");

                String latestProgress = progressMap.getOrDefault(assignmentId, "—");

                String assignmentDisplay = name + " | "
                        + description + " | "
                        + traits + " | "
                        + level + " | "
                        + latestProgress;

                // Use assignment_id to avoid duplicate entries.
                // For Other work, use its name as the key.
                String key = assignmentId.isBlank()
                        ? name
                        : assignmentId;

                assignments.put(key, assignmentDisplay);

                String fileName = node.path("file_name").asText("");

                if (!fileName.isBlank() && !files.contains(fileName)) {
                    files.add(fileName);
                }
            }

        } catch (Exception ignored) {
            // Keep Excel generation running if assignment JSON is invalid.
        }
    }

    private String firstNonBlank(String... values) {
        for (String value : values) {
            if (value != null && !value.isBlank())
                return value;
        }
        return "";
    }

    private String joinValues(Object value) {

        if (value instanceof Map<?, ?> map) {
            return map.values().stream()
                    .map(String::valueOf)
                    .distinct()
                    .collect(java.util.stream.Collectors.joining("\n"));
        }

        if (value instanceof List<?> list) {
            return list.stream()
                    .map(String::valueOf)
                    .distinct()
                    .collect(java.util.stream.Collectors.joining(", "));
        }

        return value == null ? "" : String.valueOf(value);
    }
}