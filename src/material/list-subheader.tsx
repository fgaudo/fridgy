import { View as Box, StyleSheet, Text } from 'react-native'
import { color, type } from '#styles'

const styles = StyleSheet.create({
  subheader: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 16 },
  text: { ...type.titleSmall, color: color.primary },
})

/** Material's list subheader: the name of a group of items, over them, heard as a heading. It takes no touch. */
export const listSubheader = (text: string) => (
  <Box style={styles.subheader}>
    <Text accessibilityRole='header' style={styles.text}>{text}</Text>
  </Box>
)
