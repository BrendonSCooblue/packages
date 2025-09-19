# ByteString Conversion Error Fix

## Problem

Users were encountering the following error when trying to fetch agents from the ElevenLabs API:

```
Error fetching agents: Error: Cannot convert argument to a ByteString because the character at index 90 has a value of 9553 which is greater than 255.
```

This error occurs when agent names, descriptions, or other text fields contain Unicode characters (such as emojis, symbols, or special characters) that have code points greater than 255, which cannot be converted to ByteString format.

## Root Cause

The error was happening in the `listAgentsApi` and `getAgentApi` functions when the ElevenLabs API returned agent data containing Unicode characters. The underlying HTTP client or serialization process was attempting to convert these characters to ByteString format, which only supports characters with ASCII values 0-255.

## Solution

Added a `sanitizeAgentData` function that:

1. **Recursively processes agent data** to find and sanitize problematic Unicode characters
2. **Preserves data structure** - maintains arrays as arrays and objects as objects
3. **Replaces high Unicode characters** (code points > 255) with safe fallback characters
4. **Provides helpful error messages** when ByteString conversion errors occur

### Character Replacement Strategy

- **Emojis and symbols** (code points > 255): Replaced with `?` 
- **Accented characters** (e.g., é, ç, à with code points ≤ 255): Preserved as-is
- **Arrays and objects**: Structure preserved during recursive sanitization

### Enhanced Error Handling

The functions now catch ByteString conversion errors and provide user-friendly error messages suggesting:
- Using the ElevenLabs web interface to rename agents with special characters
- Contacting support for assistance

## Files Modified

1. **`src/elevenlabs-api.ts`**:
   - Added `sanitizeAgentData()` function
   - Updated `listAgentsApi()` with sanitization and error handling
   - Updated `getAgentApi()` with sanitization and error handling

2. **`src/__tests__/elevenlabs-api.test.ts`** (new file):
   - Comprehensive tests for Unicode character handling
   - Tests for pagination and error scenarios
   - Verification of helpful error messages

3. **`src/__tests__/bytestring-fix.test.ts`** (new file):
   - Integration tests demonstrating the fix
   - Character code validation tests

## Testing

All tests pass, including:
- ✅ Existing functionality unchanged (all original tests pass)
- ✅ Unicode character sanitization works correctly
- ✅ Array/object structure preservation
- ✅ Helpful error messages for ByteString errors
- ✅ Pagination continues to work correctly

## Usage

The fix is transparent to users. When they run:

```bash
agents fetch
```

The CLI will now handle agents with Unicode characters gracefully, replacing problematic characters with safe alternatives while preserving the overall functionality.

## Backward Compatibility

This fix is fully backward compatible. Existing functionality remains unchanged, and the fix only activates when Unicode characters that would cause ByteString errors are encountered.
